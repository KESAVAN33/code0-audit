package handler

import (
	"net/http"
	"net/url"
	"strings"
	"sync"

	"luxorholidayhomes/backend/app"

	"github.com/gofiber/adaptor/v2"
)

var (
	httpHandler http.HandlerFunc
	once        sync.Once
)

func initApp() {
	fiberApp := app.CreateApp()
	httpHandler = adaptor.FiberApp(fiberApp)
}

// Handler is the serverless function entrypoint for Vercel
func Handler(w http.ResponseWriter, r *http.Request) {
	// Restore original path rewritten by Vercel
	origPath := r.Header.Get("x-matched-path")
	if origPath == "" {
		origPath = r.Header.Get("x-forwarded-uri")
	}
	if origPath == "" {
		origPath = r.Header.Get("x-original-uri")
	}
	if origPath == "" {
		if p := r.URL.Query().Get("__path"); p != "" {
			origPath = "/" + strings.TrimPrefix(p, "/")
		}
	}

	var rawQuery string
	if origPath != "" {
		if parsed, err := url.Parse(origPath); err == nil {
			r.URL.Path = parsed.Path
			rawQuery = parsed.RawQuery
		} else {
			r.URL.Path = origPath
		}
	}
	if !strings.HasPrefix(r.URL.Path, "/") {
		r.URL.Path = "/" + r.URL.Path
	}

	if rawQuery == "" {
		rawQuery = r.URL.RawQuery
	}

	// Remove __path from query params so it doesn't pollute route handlers
	if strings.Contains(rawQuery, "__path=") {
		if q, err := url.ParseQuery(rawQuery); err == nil {
			q.Del("__path")
			rawQuery = q.Encode()
		}
	}

	r.URL.RawQuery = rawQuery
	if rawQuery != "" {
		r.RequestURI = r.URL.Path + "?" + rawQuery
	} else {
		r.RequestURI = r.URL.Path
	}

	once.Do(initApp)
	httpHandler(w, r)
}
