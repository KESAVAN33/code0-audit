package utils

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"strings"
	"time"
)

// Supabase Storage helpers. The service_role key is server-only: it is used
// here to mint short-lived signed upload URLs for admins and to delete
// objects. Browsers never see it; they upload directly to the signed URL
// (which also bypasses serverless request-body limits on Vercel).

func supabaseBaseURL() string {
	return strings.TrimRight(os.Getenv("SUPABASE_URL"), "/")
}

func supabaseServiceKey() string {
	return os.Getenv("SUPABASE_SERVICE_ROLE_KEY")
}

func SupabaseBucket() string {
	if b := os.Getenv("SUPABASE_BUCKET"); b != "" {
		return b
	}
	return "villa-images"
}

// SupabaseConfigured reports whether storage env vars are present.
func SupabaseConfigured() bool {
	return supabaseBaseURL() != "" && supabaseServiceKey() != ""
}

func supabasePublicPrefix() string {
	return supabaseBaseURL() + "/storage/v1/object/public/" + SupabaseBucket() + "/"
}

// PublicObjectURL builds the public CDN URL for an object path.
func PublicObjectURL(objectPath string) string {
	return supabasePublicPrefix() + strings.TrimPrefix(objectPath, "/")
}

// StoragePathFromPublicURL extracts the object path from one of our own
// public bucket URLs. ok=false for foreign/legacy URLs.
func StoragePathFromPublicURL(raw string) (string, bool) {
	if !SupabaseConfigured() {
		return "", false
	}
	p := strings.TrimSpace(raw)
	if !strings.HasPrefix(p, supabasePublicPrefix()) {
		return "", false
	}
	objectPath := strings.TrimPrefix(p, supabasePublicPrefix())
	if objectPath == "" || strings.Contains(objectPath, "..") {
		return "", false
	}
	return objectPath, true
}

// ThumbURL maps villas/<id>/<file> -> villas/<id>/thumb/<file> for our
// bucket URLs; anything else is returned unchanged.
func ThumbURL(raw string) string {
	objectPath, ok := StoragePathFromPublicURL(raw)
	if !ok || strings.Contains(objectPath, "/thumb/") {
		return raw
	}
	dir := path.Dir(objectPath)
	if dir == "." || dir == "" {
		return raw
	}
	return PublicObjectURL(dir + "/thumb/" + path.Base(objectPath))
}

// IsOurStorageURL reports whether raw is a URL in our public bucket.
func IsOurStorageURL(raw string) bool {
	_, ok := StoragePathFromPublicURL(raw)
	return ok
}

func supabaseRequest(method, urlPath string, body []byte) ([]byte, int, error) {
	req, err := http.NewRequest(method, supabaseBaseURL()+urlPath, bytes.NewReader(body))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("apikey", supabaseServiceKey())
	req.Header.Set("Authorization", "Bearer "+supabaseServiceKey())
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	return data, resp.StatusCode, err
}

// CreateSignedUploadURL mints a Supabase signed upload URL for an object
// path. The admin browser PUTs the file bytes to the returned URL directly.
func CreateSignedUploadURL(objectPath string) (string, error) {
	if !SupabaseConfigured() {
		return "", fmt.Errorf("image storage is not configured")
	}
	endpoint := "/storage/v1/object/upload/sign/" + SupabaseBucket() + "/" + objectPath
	data, status, err := supabaseRequest(http.MethodPost, endpoint, []byte("{}"))
	if err != nil {
		return "", err
	}
	if status < 200 || status >= 300 {
		return "", fmt.Errorf("supabase sign failed (%d): %s", status, string(data))
	}
	var out struct {
		URL string `json:"url"`
	}
	if err := json.Unmarshal(data, &out); err != nil || out.URL == "" {
		return "", fmt.Errorf("unexpected supabase sign response")
	}
	if strings.HasPrefix(out.URL, "http") {
		return out.URL, nil
	}
	return supabaseBaseURL() + "/storage/v1" + out.URL, nil
}

// DeleteStorageObjects removes objects (and their thumbnails are the
// caller's responsibility to include) from the bucket.
func DeleteStorageObjects(objectPaths []string) error {
	if !SupabaseConfigured() {
		return fmt.Errorf("image storage is not configured")
	}
	if len(objectPaths) == 0 {
		return nil
	}
	body, _ := json.Marshal(map[string][]string{"prefixes": objectPaths})
	_, status, err := supabaseRequest(http.MethodDelete, "/storage/v1/object/"+SupabaseBucket(), body)
	if err != nil {
		return err
	}
	if status < 200 || status >= 300 {
		return fmt.Errorf("supabase delete failed (%d)", status)
	}
	return nil
}

// DownloadImageBytes fetches a public image URL for email attachment use.
// HTTPS only, short timeout, hard size cap: a broken/slow/huge cover image
// must never block or bloat a booking confirmation email.
func DownloadImageBytes(rawURL string) ([]byte, string, error) {
	if !strings.HasPrefix(rawURL, "https://") {
		return nil, "", fmt.Errorf("only https image URLs can be downloaded")
	}
	client := &http.Client{Timeout: 6 * time.Second}
	resp, err := client.Get(rawURL) //nolint:gosec // URL comes from our own DB records
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("image fetch failed (%d)", resp.StatusCode)
	}
	if ct := resp.Header.Get("Content-Type"); ct != "" && !strings.HasPrefix(ct, "image/") {
		return nil, "", fmt.Errorf("url is not an image (%s)", ct)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, 3<<20))
	if err != nil {
		return nil, "", err
	}
	if len(data) >= 3<<20 {
		return nil, "", fmt.Errorf("image too large to attach")
	}
	name := path.Base(strings.Split(rawURL, "?")[0])
	if name == "." || name == "/" || name == "" {
		name = "villa-cover.jpg"
	}
	return data, name, nil
}
