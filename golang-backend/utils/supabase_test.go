package utils

import (
	"strings"
	"testing"
)

func TestStorageURLHelpers(t *testing.T) {
	t.Setenv("SUPABASE_URL", "https://proj.supabase.co")
	t.Setenv("SUPABASE_SERVICE_ROLE_KEY", "test-key")
	t.Setenv("SUPABASE_BUCKET", "villa-images")

	pub := PublicObjectURL("villas/abc/file.webp")
	wantPrefix := "https://proj.supabase.co/storage/v1/object/public/villa-images/"
	if !strings.HasPrefix(pub, wantPrefix) {
		t.Fatalf("PublicObjectURL = %q, want prefix %q", pub, wantPrefix)
	}

	path, ok := StoragePathFromPublicURL(pub)
	if !ok || path != "villas/abc/file.webp" {
		t.Fatalf("StoragePathFromPublicURL = %q,%v", path, ok)
	}

	if _, ok := StoragePathFromPublicURL("https://evil.example.com/villas/abc/file.webp"); ok {
		t.Fatal("foreign host must be rejected")
	}
	if _, ok := StoragePathFromPublicURL("/local/opal.jpg"); ok {
		t.Fatal("legacy local path is not a storage URL")
	}
	if _, ok := StoragePathFromPublicURL(wantPrefix + "../secret"); ok {
		t.Fatal("path traversal segment must be rejected")
	}

	thumb := ThumbURL(pub)
	if !strings.HasSuffix(thumb, "/villas/abc/thumb/file.webp") {
		t.Fatalf("ThumbURL = %q", thumb)
	}
	if again := ThumbURL(thumb); again != thumb {
		t.Fatalf("ThumbURL not idempotent: %q vs %q", again, thumb)
	}
	if legacy := ThumbURL("/opal/opal1.jpg"); legacy != "/opal/opal1.jpg" {
		t.Fatalf("legacy URL must pass through, got %q", legacy)
	}
}

func TestDownloadImageBytesRejectsNonHTTPS(t *testing.T) {
	if _, _, err := DownloadImageBytes("http://proj.supabase.co/x.jpg"); err == nil {
		t.Fatal("http URLs must be rejected")
	}
	if _, _, err := DownloadImageBytes("/opal/opal1.jpg"); err == nil {
		t.Fatal("relative URLs must be rejected")
	}
}
