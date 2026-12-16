import { useEffect, useState } from "react";
import { API_BASE_URL } from "../config/api.js";
import { fetchVillasCached } from "./apiClient";

// Helper functions and collection maps for Villa Images & Fallback Data

export const villaImageCollections = {
  "Amrith Palace": [
    "/AmrithPalace/AP8.jpg", "/AmrithPalace/AP2.jpg", "/AmrithPalace/AP3.jpg", "/AmrithPalace/AP4.jpg",
    "/AmrithPalace/AP5.jpg", "/AmrithPalace/AP6.jpg", "/AmrithPalace/AP7.jpg", "/AmrithPalace/AP1.jpg",
    "/AmrithPalace/AP9.jpg", "/AmrithPalace/AP10.jpg", "/AmrithPalace/AP11.jpg", "/AmrithPalace/AP12.jpg"
  ],
  "East Coast Villa": [
    "/eastcoastvilla/EC1.jpg", "/eastcoastvilla/EC2.jpg", "/eastcoastvilla/EC3.jpg", "/eastcoastvilla/EC4.jpg",
    "/eastcoastvilla/EC5.jpg", "/eastcoastvilla/EC6.jpg", "/eastcoastvilla/EC7.jpg", "/eastcoastvilla/EC8.jpg"
  ],
  "Ram Water Villa": [
    "/ramwatervilla/RW19.jpg", "/ramwatervilla/RW2.jpg", "/ramwatervilla/RW3.jpg", "/ramwatervilla/RW4.jpg",
    "/ramwatervilla/RW5.jpg", "/ramwatervilla/RW6.jpg", "/ramwatervilla/RW7.jpg", "/ramwatervilla/RW8.jpg"
  ],
  "Empire Anand Villa Samudra": [
    "/empireanandvillasamudra/anandvilla1.jpg", "/empireanandvillasamudra/anandvilla2.jpg",
    "/empireanandvillasamudra/anandvilla3.jpg", "/empireanandvillasamudra/anandvilla4.jpg",
    "/empireanandvillasamudra/anandvilla5.jpg", "/empireanandvillasamudra/anandvilla6.jpg"
  ],
  "Lavish Villa I": [
    "/LavishVilla 1/lvone18.jpg", "/LavishVilla 1/lvone2.jpg", "/LavishVilla 1/lvone3.jpg", "/LavishVilla 1/lvone4.jpg",
    "/LavishVilla 1/lvone5.jpg", "/LavishVilla 1/lvone6.jpg", "/LavishVilla 1/lvone7.jpg"
  ],
  "Lavish Villa II": [
    "/LavishVilla 2/lvtwo4.jpg", "/LavishVilla 2/lvtwo2.jpg", "/LavishVilla 2/lvtwo3.jpg", "/LavishVilla 2/lvtwo1.jpg",
    "/LavishVilla 2/lvtwo5.jpg", "/LavishVilla 2/lvtwo6.jpg", "/LavishVilla 2/lvtwo7.jpg"
  ],
  "Lavish Villa III": [
    "/LavishVilla 3/lvthree17.jpg", "/LavishVilla 3/lvthree2.jpg", "/LavishVilla 3/lvthree3.jpg", "/LavishVilla 3/lvthree4.jpg",
    "/LavishVilla 3/lvthree5.jpg", "/LavishVilla 3/lvthree6.jpg"
  ],
  "Opal Villa": [
    "/opal/opal5.jpg", "/opal/opal1.jpg", "/opal/opal2.jpg", "/opal/opal3.jpg",
    "/opal/opal4.jpg", "/opal/opal6.jpg", "/opal/opal7.jpg", "/opal/opal8.jpg",
    "/opal/opal9.jpg", "/opal/opal10.jpg", "/opal/opal11.jpg", "/opal/opal12.jpg",
    "/opal/opal13.jpg", "/opal/opal14.jpg", "/opal/opal15.jpg", "/opal/opal16.jpg",
    "/opal/opal17.jpg", "/opal/opal18.jpg", "/opal/opal19.jpg", "/opal/opal20.jpg",
    "/opal/opal21.jpg", "/opal/opal22.jpg"
  ],
  "Hermes Villa 4Bhk": [
    "/hermesvilla/hermes1.jpg", "/hermesvilla/hermes2.jpg", "/hermesvilla/hermes3.jpg", "/hermesvilla/hermes4.jpg",
    "/hermesvilla/hermes5.jpg", "/hermesvilla/hermes6.jpg", "/hermesvilla/hermes7.jpg", "/hermesvilla/hermes8.jpg",
    "/hermesvilla/hermes9.jpg", "/hermesvilla/hermes10.jpg", "/hermesvilla/hermes11.jpg", "/hermesvilla/hermes12.jpg",
    "/hermesvilla/hermes13.jpg", "/hermesvilla/hermes14.jpg", "/hermesvilla/hermes15.jpg", "/hermesvilla/hermes16.jpg",
    "/hermesvilla/hermes17.jpg", "/hermesvilla/hermes18.jpg", "/hermesvilla/hermes19.jpg", "/hermesvilla/hermes20.jpg",
    "/hermesvilla/hermes21.jpg"
  ],
  "Ram New Water Villa 5Bhk": [
    "/ramnewwatervilla/ramnew1.jpg", "/ramnewwatervilla/ramnew2.jpg", "/ramnewwatervilla/ramnew3.jpg", "/ramnewwatervilla/ramnew4.jpg",
    "/ramnewwatervilla/ramnew5.jpg", "/ramnewwatervilla/ramnew6.jpg", "/ramnewwatervilla/ramnew7.jpg", "/ramnewwatervilla/ramnew8.jpg",
    "/ramnewwatervilla/ramnew9.jpg", "/ramnewwatervilla/ramnew10.jpg", "/ramnewwatervilla/ramnew11.jpg", "/ramnewwatervilla/ramnew12.jpg",
    "/ramnewwatervilla/ramnew13.jpg", "/ramnewwatervilla/ramnew14.jpg", "/ramnewwatervilla/ramnew15.jpg", "/ramnewwatervilla/ramnew16.jpg",
    "/ramnewwatervilla/ramnew17.jpg", "/ramnewwatervilla/ramnew18.jpg", "/ramnewwatervilla/ramnew19.jpg", "/ramnewwatervilla/ramnew20.jpg",
    "/ramnewwatervilla/ramnew21.jpg"
  ],
  "Rooftop Villa 2Bhk": [
    "/rooftopvilla/rooftop1.jpg", "/rooftopvilla/rooftop2.jpg", "/rooftopvilla/rooftop3.jpg", "/rooftopvilla/rooftop4.jpg",
    "/rooftopvilla/rooftop5.jpg", "/rooftopvilla/rooftop6.jpg", "/rooftopvilla/rooftop7.jpg", "/rooftopvilla/rooftop8.jpg",
    "/rooftopvilla/rooftop9.jpg", "/rooftopvilla/rooftop10.jpg", "/rooftopvilla/rooftop11.jpg", "/rooftopvilla/rooftop12.jpg",
    "/rooftopvilla/rooftop13.jpg", "/rooftopvilla/rooftop14.jpg", "/rooftopvilla/rooftop15.jpg", "/rooftopvilla/rooftop16.jpg",
    "/rooftopvilla/rooftop17.jpg", "/rooftopvilla/rooftop18.jpg", "/rooftopvilla/rooftop19.jpg", "/rooftopvilla/rooftop20.jpg",
    "/rooftopvilla/rooftop21.jpg", "/rooftopvilla/rooftop22.jpg", "/rooftopvilla/rooftop23.jpg"
  ]
};

export const getBestMatchingVillaImages = (villaName = "") => {
  if (!villaName) return villaImageCollections["Amrith Palace"];

  if (villaImageCollections[villaName]) {
    return villaImageCollections[villaName];
  }

  const lowercase = villaName.toLowerCase().trim();
  for (const [key, imageArray] of Object.entries(villaImageCollections)) {
    if (key.toLowerCase().trim() === lowercase) {
      return imageArray;
    }
  }

  for (const [key, imageArray] of Object.entries(villaImageCollections)) {
    if (lowercase.includes(key.toLowerCase()) || key.toLowerCase().includes(lowercase)) {
      return imageArray;
    }
  }

  const nameKeywords = {
    "hermes": "Hermes Villa 4Bhk",
    "rooftop": "Rooftop Villa 2Bhk",
    "ram new": "Ram New Water Villa 5Bhk",
    "new ram": "Ram New Water Villa 5Bhk",
    "ramnew": "Ram New Water Villa 5Bhk",
    "opal": "Opal Villa",
    "amrith": "Amrith Palace",
    "palace": "Amrith Palace",
    "east coast": "East Coast Villa",
    "eastcoast": "East Coast Villa",
    "ram water": "Ram Water Villa",
    "ramwater": "Ram Water Villa",
    "empire": "Empire Anand Villa Samudra",
    "anand": "Empire Anand Villa Samudra",
    "samudra": "Empire Anand Villa Samudra",
    "lavish villa 1": "Lavish Villa I",
    "lavish villa i": "Lavish Villa I",
    "lavish villa 2": "Lavish Villa II",
    "lavish villa ii": "Lavish Villa II",
    "lavish villa 3": "Lavish Villa III",
    "lavish villa iii": "Lavish Villa III"
  };

  for (const [keyword, villaKey] of Object.entries(nameKeywords)) {
    if (lowercase.includes(keyword)) {
      return villaImageCollections[villaKey];
    }
  }

  return villaImageCollections["Amrith Palace"];
};

export const createFallbackProperties = () => {
  const fallbackList = [
    {
      name: "Amrith Palace",
      location: "ECR, Chennai",
      price: 25000,
      weekendPrice: 30000,
      bedrooms: 4,
      bathrooms: 4,
      guests: 12,
      rating: 4.9,
      description: "Experience royal luxury at Amrith Palace with private pool, lush green lawn, and spacious oceanview balconies."
    },
    {
      name: "East Coast Villa",
      location: "Mahabalipuram, Chennai",
      price: 18000,
      weekendPrice: 22000,
      bedrooms: 3,
      bathrooms: 3,
      guests: 8,
      rating: 4.8,
      description: "A peaceful seaside sanctuary featuring modern amenities, private garden, and direct beach access."
    },
    {
      name: "Ram Water Villa",
      location: "ECR Road, Kovalam",
      price: 22000,
      weekendPrice: 27000,
      bedrooms: 4,
      bathrooms: 4,
      guests: 10,
      rating: 4.85,
      description: "Luxury waterfront villa with infinity pool, gazebo, BBQ setup, and elegant living spaces."
    },
    {
      name: "Empire Anand Villa Samudra",
      location: "ECR, Chennai",
      price: 28000,
      weekendPrice: 35000,
      bedrooms: 5,
      bathrooms: 5,
      guests: 15,
      rating: 4.95,
      description: "Grand beachside estate ideal for corporate retreats and grand family celebrations."
    },
    {
      name: "Lavish Villa I",
      location: "ECR Beach Road",
      price: 20000,
      weekendPrice: 24000,
      bedrooms: 3,
      bathrooms: 3,
      guests: 8,
      rating: 4.75,
      description: "Cozy lavish stay with private swimming pool and modern indoor games area."
    },
    {
      name: "Lavish Villa II",
      location: "Muttukadu, ECR",
      price: 21000,
      weekendPrice: 25000,
      bedrooms: 4,
      bathrooms: 4,
      guests: 10,
      rating: 4.8,
      description: "Contemporary architectural gem with climate-controlled pool and outdoor dining pavilion."
    },
    {
      name: "Opal Villa",
      location: "ECR, Chennai",
      price: 25000,
      weekendPrice: 35000,
      bedrooms: 4,
      bathrooms: 4,
      guests: 10,
      rating: 4.8,
      description: "Luxurious contemporary villa featuring private pool, elegant living spaces, and top-tier amenities."
    },
    {
      name: "Hermes Villa 4Bhk",
      location: "Akkarai ECR, Chennai",
      price: 20000,
      weekendPrice: 35000,
      bedrooms: 4,
      bathrooms: 5,
      guests: 15,
      rating: 4.9,
      description: "Exclusive 1-acre luxury 4BHK private beach house in Akkarai, ECR, 200m from Kaka Beach with private swimming pool and huge landscaped lawn."
    },
    {
      name: "Ram New Water Villa 5Bhk",
      location: "Nemmeli ECR, Chennai",
      price: 32000,
      weekendPrice: 42000,
      bedrooms: 5,
      bathrooms: 5,
      guests: 15,
      rating: 4.9,
      description: "Stunning new 5BHK luxury private villa in Nemmeli, Chennai ECR featuring private swimming pool, spacious AC bedrooms and premium amenities."
    },
    {
      name: "Rooftop Villa 2Bhk",
      location: "Nemmeli ECR, Chennai",
      price: 8500,
      weekendPrice: 15500,
      bedrooms: 2,
      bathrooms: 2,
      guests: 6,
      rating: 4.85,
      description: "Luxor Holiday Home Stays Rooftop 2BHK Private Villa in Nemmeli, Chennai ECR with exclusive rooftop swimming pool, perfect for couples and families."
    }
  ];

  return fallbackList.map((villa, idx) => {
    const images = getBestMatchingVillaImages(villa.name);
    return {
      id: `fallback-${idx}`,
      _id: `fallback-${idx}`,
      name: villa.name,
      roomType: villa.name,
      hotel: {
        name: villa.name,
        address: villa.location,
        city: villa.location.split(",")[0]?.trim() || "ECR",
      },
      images: images.slice(0, 5),
      allImages: images,
      pricePerNight: villa.price.toLocaleString(),
      pricing: {
        weekday: villa.price.toLocaleString(),
        weekend: villa.weekendPrice.toLocaleString(),
        holiday: Math.round(villa.weekendPrice * 1.2).toLocaleString(),
      },
      description: villa.description,
      amenities: ["Private Pool", "Free WiFi", "AC", "Power Backup", "Garden", "Parking"],
      capacity: villa.guests,
      rating: villa.rating,
      rooms: villa.bedrooms,
      area: "",
      features: {
        bedrooms: villa.bedrooms,
        bathrooms: villa.bathrooms,
        balcony: "",
        speciality: "",
      },
    };
  });
};

export const getVillaImage = (villaName) => {
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='600' viewBox='0 0 800 600'%3E%3Crect width='800' height='600' fill='%23f3f4f6'/%3E%3Ctext x='400' y='300' font-family='Arial' font-size='32' text-anchor='middle' fill='%23666'%3E${encodeURIComponent(villaName || 'Villa')}%3C/text%3E%3C/svg%3E`;
};

export const getDisplayVillaImage = (villa, thumb = false) => villaCoverImage(villa, { thumb });

export const formatCompactPrice = (price) => {
  if (!price || isNaN(Number(price))) return "0";
  const num = Number(price);
  if (num >= 1000) {
    return `${Math.round(num / 1000)}k`;
  }
  return `${num}`;
};

export const getAccurateVillaPrice = (villa) => {
  // Opal Villa charges hardcoded tiers (see backend PriceBooking), not the
  // DB seed prices — mirror the listing page's ₹40,000 weekday anchor.
  if ((villa?.name || "").trim().toLowerCase() === "opal villa") {
    return { weekday: 40000, weekend: 45000 };
  }
  return {
    weekday: Number(villa?.weekdayPrice || villa?.price) || 0,
    weekend: Number(villa?.weekendPrice || villa?.weekendprice) || 0,
  };
};

// --- Supabase Storage / DB-first image helpers ---
// Villa photos now live in Supabase Storage; the DB `images` array holds
// public URLs (legacy local "/path" values still work during transition).
// Cover = mainImage === images[0] everywhere (order 1).

export const isStorageImageUrl = (u) =>
  typeof u === "string" && u.includes("/storage/v1/object/public/villa-images/");

// Card/list variant: villas/<id>/<file> -> villas/<id>/thumb/<file>
export const storageThumbUrl = (u) => {
  if (!isStorageImageUrl(u) || u.includes("/thumb/")) return u;
  const i = u.lastIndexOf("/");
  return i > 0 ? `${u.slice(0, i + 1)}thumb/${u.slice(i + 1)}` : u;
};

export const withCoverFirst = (list, cover) => {
  const arr = [...new Set((Array.isArray(list) ? list : []).filter(Boolean))];
  const c = typeof cover === "string" ? cover.trim() : "";
  if (!c) return arr;
  return [c, ...arr.filter((x) => x !== c)];
};

export const villaCoverImage = (villa, { thumb = false } = {}) => {
  if (!villa) return getVillaImage("");
  const fromDb = villa.mainImage || villa.images?.[0];
  const url = fromDb || getBestMatchingVillaImages(villa.name || "")?.[0] || getVillaImage(villa.name);
  return thumb ? storageThumbUrl(url) : url;
};

export const villaGalleryImages = (villa) => {
  if (!villa) return [];
  const db = Array.isArray(villa.images) ? villa.images.filter(Boolean) : [];
  if (db.length) return withCoverFirst(db, villa.mainImage);
  if (villa.mainImage) return [villa.mainImage];
  return getBestMatchingVillaImages(villa.name || "");
};

// Guarded img onError: swaps to fallback once, never loops.
export const imageErrorHandler = (fallbackSrc) => (e) => {
  const el = e?.currentTarget;
  if (!el || el.dataset.fbk) return;
  el.dataset.fbk = "1";
  el.src = fallbackSrc || getVillaImage("");
};

// Name -> cover-URL map for pages that only have a booking's villaName
// (MyBookings, BookingDetails, BookingReview). Cached single fetch.
let coverMapPromise = null;
export const fetchVillaCoverMap = () => {
  if (!coverMapPromise) {
    coverMapPromise = fetchVillasCached()
      .then((j) => {
        const list = Array.isArray(j) ? j : (j.villas || j.data || []);
        const map = {};
        list.forEach((v) => {
          const c = v.mainImage || v.images?.[0];
          if (v.name && c) map[v.name.toLowerCase().trim()] = c;
        });
        return map;
      })
      .catch(() => {
        // Allow a later mount/recovery to retry instead of caching an empty map.
        coverMapPromise = null;
        return {};
      });
  }
  return coverMapPromise;
};

export const coverForName = (map, name) => {
  if (!name || !map) return null;
  const n = String(name).toLowerCase().trim();
  if (map[n]) return map[n];
  const hit = Object.entries(map).find(([k]) => k.includes(n) || n.includes(k));
  return hit ? hit[1] : null;
};

export const useVillaCoverMap = () => {
  const [map, setMap] = useState({});
  useEffect(() => {
    let alive = true;
    fetchVillaCoverMap().then((m) => {
      if (alive) setMap(m);
    });
    return () => {
      alive = false;
    };
  }, []);
  return map;
};
