package controllers

import (
	"strconv"

	"github.com/gofiber/fiber/v2"
)

const (
	defaultPageSize = 50
	maxPageSize     = 100
)

func pagination(c *fiber.Ctx) (limit, offset, page int) {
	limit = defaultPageSize
	page = 1
	if value, err := strconv.Atoi(c.Query("pageSize")); err == nil && value > 0 {
		if value > maxPageSize {
			value = maxPageSize
		}
		limit = value
	}
	if value, err := strconv.Atoi(c.Query("page")); err == nil && value > 0 {
		page = value
	}
	offset = (page - 1) * limit
	return limit, offset, page
}

func pageMeta(total int64, page, limit int) fiber.Map {
	return fiber.Map{
		"page":     page,
		"pageSize": limit,
		"total":    total,
		"hasMore":  int64(page*limit) < total,
	}
}
