import { useState, useEffect, useCallback, useRef } from "react"
import { ChevronLeft, ChevronRight, Grid3X3, X, Maximize2 } from "lucide-react"
import { storageThumbUrl } from "../../utils/villaImageUtils"

// Helper to resolve optimized thumbnail URL if available
const getOptimizedThumbnail = (imgSrc) => {
  if (!imgSrc || typeof imgSrc !== "string") return imgSrc || "/placeholder.svg"
  // Supabase objects have real /thumb/ variants — use them directly instead
  // of fabricating legacy /optimized/ paths that 404.
  if (imgSrc.includes("/storage/v1/object/public/villa-images/")) {
    return storageThumbUrl(imgSrc)
  }
  if (imgSrc.includes("-thumbnail.webp") || imgSrc.startsWith("data:") || imgSrc.startsWith("blob:")) {
    return imgSrc
  }
  const lastSlashIndex = imgSrc.lastIndexOf("/")
  if (lastSlashIndex !== -1) {
    const dir = imgSrc.slice(0, lastSlashIndex)
    const file = imgSrc.slice(lastSlashIndex + 1)
    const dotIndex = file.lastIndexOf(".")
    if (dotIndex !== -1) {
      const baseName = file.slice(0, dotIndex)
      return `${dir}/optimized/${baseName}-thumbnail.webp`
    }
  }
  return imgSrc
}

// Subcomponent for each modal thumbnail item with skeleton loading state
function ModalThumbnail({ img, idx, isActive, onClick }) {
  const [isLoaded, setIsLoaded] = useState(false)
  const [thumbSrc, setThumbSrc] = useState(() => getOptimizedThumbnail(img))

  return (
    <button
      data-index={idx}
      type="button"
      onClick={onClick}
      className={`relative flex-shrink-0 w-14 h-11 sm:w-18 sm:h-14 rounded-lg overflow-hidden transition-all duration-200 cursor-pointer bg-neutral-900 ${
        isActive
          ? "border-2 border-[#D4AF37] ring-2 ring-[#D4AF37]/50 scale-105 opacity-100 shadow-md shadow-[#D4AF37]/30"
          : "opacity-50 hover:opacity-90 border border-white/10"
      }`}
      aria-label={`Photo ${idx + 1}`}
    >
      {/* Loading Skeleton */}
      {!isLoaded && (
        <div className="absolute inset-0 bg-white/10 animate-pulse flex items-center justify-center">
          <div className="w-2.5 h-2.5 rounded-full border border-t-[#D4AF37] border-white/20 animate-spin" />
        </div>
      )}

      <img
        src={encodeURI(thumbSrc)}
        alt=""
        loading="lazy"
        onLoad={() => setIsLoaded(true)}
        onError={() => {
          // Fall back to original image if optimized thumbnail fails
          if (thumbSrc !== img) {
            setThumbSrc(img)
          } else {
            setIsLoaded(true)
          }
        }}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          isLoaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </button>
  )
}

export default function VillaGallery({ villa }) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalImageIndex, setModalImageIndex] = useState(0)
  const [isMainImageLoading, setIsMainImageLoading] = useState(true)
  const thumbnailStripRef = useRef(null)

  const images = villa?.images && villa.images.length > 0 ? villa.images : ["/placeholder.svg"]

  // Keep indexes valid when navigating between villas with fewer photos.
  useEffect(() => {
    if (currentImageIndex >= images.length) setCurrentImageIndex(0)
    if (modalImageIndex >= images.length) setModalImageIndex(0)
  }, [images.length, currentImageIndex, modalImageIndex])

  const nextImage = (e) => {
    if (e) e.stopPropagation()
    setCurrentImageIndex((prev) => (prev + 1) % images.length)
  }

  const prevImage = (e) => {
    if (e) e.stopPropagation()
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length)
  }

  const openModal = (index) => {
    setModalImageIndex(index)
    setIsMainImageLoading(true)
    setIsModalOpen(true)
  }

  const closeModal = () => {
    setIsModalOpen(false)
  }

  const nextModalImage = useCallback(() => {
    setIsMainImageLoading(true)
    setModalImageIndex((prev) => (prev + 1) % images.length)
  }, [images.length])

  const prevModalImage = useCallback(() => {
    setIsMainImageLoading(true)
    setModalImageIndex((prev) => (prev - 1 + images.length) % images.length)
  }, [images.length])

  const selectModalImage = (index) => {
    if (index !== modalImageIndex) {
      setIsMainImageLoading(true)
      setModalImageIndex(index)
    }
  }

  // Preload adjacent images for smooth instant transitions
  useEffect(() => {
    if (!isModalOpen || !images || images.length === 0) return

    const preloadIndices = [
      (modalImageIndex + 1) % images.length,
      (modalImageIndex - 1 + images.length) % images.length,
      (modalImageIndex + 2) % images.length,
    ]

    preloadIndices.forEach((idx) => {
      const src = images[idx]
      if (src && typeof src === "string") {
        const img = new Image()
        img.src = encodeURI(src)
      }
    })
  }, [modalImageIndex, isModalOpen, images])

  // Keyboard navigation
  useEffect(() => {
    if (!isModalOpen) return

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        closeModal()
      } else if (e.key === "ArrowRight") {
        nextModalImage()
      } else if (e.key === "ArrowLeft") {
        prevModalImage()
      }
    }

    // Lock body scroll
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [isModalOpen, nextModalImage, prevModalImage])

  // Auto scroll active thumbnail into view
  useEffect(() => {
    if (isModalOpen && thumbnailStripRef.current) {
      const activeThumb = thumbnailStripRef.current.querySelector(`[data-index="${modalImageIndex}"]`)
      if (activeThumb) {
        activeThumb.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" })
      }
    }
  }, [modalImageIndex, isModalOpen])

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
      {/* Main Gallery Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 h-[320px] sm:h-[400px] lg:h-[480px] rounded-2xl overflow-hidden border border-gray-200 bg-gray-100">
        {/* Hero Image */}
        <div
          role="button"
          tabIndex={0}
          aria-label={`Open photo gallery (${currentImageIndex + 1} of ${images.length})`}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              openModal(currentImageIndex)
            }
          }}
          className="lg:col-span-2 relative group cursor-pointer overflow-hidden bg-gray-900"
          onClick={() => openModal(currentImageIndex)}
        >
          <img
            src={encodeURI(images[currentImageIndex] || images[0])}
            alt={villa?.name || "Villa"}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            onError={(e) => {
              if (e.currentTarget.dataset.fbk) return
              e.currentTarget.dataset.fbk = "1"
              e.currentTarget.src = "/placeholder.svg"
            }}
          />

          {/* Expand Hint on Hover */}
          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
            <span className="bg-black/70 text-white text-xs sm:text-sm px-3 py-1.5 rounded-full flex items-center gap-1.5 backdrop-blur-md">
              <Maximize2 className="w-3.5 h-3.5 text-[#D4AF37]" />
              Click to preview
            </span>
          </div>

          {/* Navigation Arrows on Hero */}
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={prevImage}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 bg-white/90 hover:bg-white rounded-full flex items-center justify-center border border-gray-200 transition-all duration-200 hover:scale-110 z-10 cursor-pointer shadow-md"
                aria-label="Previous image"
              >
                <ChevronLeft className="h-4 w-4 text-gray-700" />
              </button>

              <button
                type="button"
                onClick={nextImage}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 bg-white/90 hover:bg-white rounded-full flex items-center justify-center border border-gray-200 transition-all duration-200 hover:scale-110 z-10 cursor-pointer shadow-md"
                aria-label="Next image"
              >
                <ChevronRight className="h-4 w-4 text-gray-700" />
              </button>
            </>
          )}

          {/* Image Counter */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/70 text-white text-xs sm:text-sm px-3 py-1 rounded-full backdrop-blur-sm pointer-events-none">
            {currentImageIndex + 1} / {images.length}
          </div>
        </div>

        {/* Thumbnail Grid (Desktop / Tablet) */}
        <div className="hidden lg:grid col-span-2 grid-cols-2 gap-3">
          {Array.from({ length: Math.min(4, Math.max(0, images.length - 1)) }, (_, k) => (currentImageIndex + 1 + k) % images.length).map((actualIndex, index) => {
            const image = images[actualIndex]
            const isLast = index === 3 && images.length > 5

            return (
              <div
                key={actualIndex}
                className="relative group cursor-pointer overflow-hidden rounded-xl bg-gray-900"
                onClick={() => openModal(actualIndex)}
              >
                <img
                  src={encodeURI(image || "/placeholder.svg")}
                  alt={`${villa?.name || "Villa"} - Photo ${actualIndex + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-all duration-300 group-hover:scale-110 group-hover:brightness-105"
                  onError={(e) => {
                    if (e.currentTarget.dataset.fbk) return
                    e.currentTarget.dataset.fbk = "1"
                    e.currentTarget.src = "/placeholder.svg"
                  }}
                />

                {/* Show More Overlay on Last Thumbnail */}
                {isLast && (
                  <div className="absolute inset-0 bg-black/60 hover:bg-black/70 flex flex-col items-center justify-center transition-all duration-300">
                    <span className="text-white text-2xl font-bold text-center">
                      +{images.length - 4}
                    </span>
                    <span className="text-white text-xs font-medium tracking-wide mt-1">
                      More Photos
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* View All Photos Button */}
      <div className="flex justify-center mt-4">
        <button
          type="button"
          onClick={() => openModal(0)}
          className="flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 bg-white hover:bg-gray-50 border border-gray-300 hover:border-[#D4AF37] rounded-xl transition-all duration-200 text-sm sm:text-base font-semibold text-gray-800 hover:text-[#D4AF37] active:scale-95 shadow-sm"
        >
          <Grid3X3 className="h-4 w-4 text-[#D4AF37]" />
          <span>View All {images.length} Photos</span>
        </button>
      </div>

      {/* Interactive Center Lightbox Popup Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo gallery"
          className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6"
          onClick={closeModal}
        >
          {/* Top Bar */}
          <div
            className="flex items-center justify-between w-full max-w-7xl mx-auto pb-3 text-white z-20"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="font-semibold text-sm sm:text-base text-gray-100 truncate max-w-[200px] sm:max-w-md">
                {villa?.name || "Villa Gallery"}
              </span>
              <span className="bg-white/10 px-2.5 py-1 rounded-full text-xs sm:text-sm font-medium text-gray-300">
                {modalImageIndex + 1} of {images.length}
              </span>
            </div>

            <button
              type="button"
              onClick={closeModal}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 text-white transition-all duration-200 hover:rotate-90 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Center Main Stage */}
          <div
            className="relative flex-1 flex items-center justify-center min-h-0 py-2 sm:py-4 z-10 w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Previous Button */}
            {images.length > 1 && (
              <button
                type="button"
                onClick={prevModalImage}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-all duration-200 hover:scale-110 z-30 cursor-pointer"
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* Centered Image with Elegant Loading State */}
            <div className="relative max-h-full max-w-full flex items-center justify-center px-2 min-h-[300px] sm:min-h-[460px] w-full">
              {/* Spinner & Placeholder State */}
              {isMainImageLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 pointer-events-none">
                  <div className="relative w-12 h-12">
                    <div className="absolute inset-0 rounded-full border-2 border-white/20"></div>
                    <div className="absolute inset-0 rounded-full border-2 border-t-[#D4AF37] border-r-transparent border-b-transparent border-l-transparent animate-spin"></div>
                  </div>
                  <span className="text-xs text-gray-400 tracking-wider uppercase font-medium animate-pulse">
                    Loading photo...
                  </span>
                </div>
              )}

              <img
                key={modalImageIndex}
                src={encodeURI(images[modalImageIndex])}
                alt={`${villa?.name || "Villa"} - ${modalImageIndex + 1}`}
                loading="eager"
                onLoad={() => setIsMainImageLoading(false)}
                onError={(e) => {
                  setIsMainImageLoading(false)
                  if (e.currentTarget.dataset.fbk) return
                  e.currentTarget.dataset.fbk = "1"
                  e.currentTarget.src = "/placeholder.svg"
                }}
                className={`max-h-[60vh] sm:max-h-[70vh] max-w-[92vw] sm:max-w-[85vw] object-contain rounded-xl border border-white/10 shadow-2xl transition-all duration-300 ${
                  isMainImageLoading ? "opacity-0 scale-95" : "opacity-100 scale-100"
                }`}
              />
            </div>

            {/* Next Button */}
            {images.length > 1 && (
              <button
                type="button"
                onClick={nextModalImage}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-all duration-200 hover:scale-110 z-30 cursor-pointer"
                aria-label="Next photo"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Thumbnail Strip */}
          <div
            className="w-full max-w-5xl mx-auto pt-2 z-20"
            onClick={(e) => e.stopPropagation()}
          >
            {/* w-max + mx-auto centres the strip when it fits and keeps the
                first photo reachable when 20+ thumbnails overflow: plain
                justify-center on an overflowing flex row pushes the leading
                items to negative x, where they can never be scrolled to. */}
            <div
              ref={thumbnailStripRef}
              className="flex items-center gap-2 overflow-x-auto py-2 px-2 scrollbar-none w-max mx-auto max-w-full"
            >
              {images.map((img, idx) => (
                <ModalThumbnail
                  key={idx}
                  img={img}
                  idx={idx}
                  isActive={modalImageIndex === idx}
                  onClick={() => selectModalImage(idx)}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
