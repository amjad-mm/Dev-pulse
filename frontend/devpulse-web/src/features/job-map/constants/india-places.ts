export interface IndiaPlace {
  name: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
  kind: "major_it_hub" | "district_hq" | "town" | "it_hub";
  category: "major_it_hub" | "kerala_city";
  aliases?: string[];
}

export const MAJOR_INDIA_IT_HUBS: IndiaPlace[] = [
  {
    name: "Bengaluru",
    district: "Bengaluru Urban",
    state: "Karnataka",
    lat: 12.9716,
    lng: 77.5946,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["bangalore", "blr", "whitefield", "electronic city", "koramangala", "indiranagar"],
  },
  {
    name: "Hyderabad",
    district: "Hyderabad",
    state: "Telangana",
    lat: 17.4435,
    lng: 78.3772,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["hyd", "hitec city", "gachibowli", "madhapur", "kondapur"],
  },
  {
    name: "Pune",
    district: "Pune",
    state: "Maharashtra",
    lat: 18.5204,
    lng: 73.8567,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["hinjewadi", "kharadi", "magarpatta", "baner"],
  },
  {
    name: "Chennai",
    district: "Chennai",
    state: "Tamil Nadu",
    lat: 13.0827,
    lng: 80.2707,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["madras", "omr", "tidel park", "guindy", "sholinganallur"],
  },
  {
    name: "Mumbai",
    district: "Mumbai",
    state: "Maharashtra",
    lat: 19.076,
    lng: 72.8777,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["bombay", "navi mumbai", "andheri", "powai", "bkc", "thane"],
  },
  {
    name: "Delhi NCR",
    district: "New Delhi",
    state: "Delhi",
    lat: 28.6139,
    lng: 77.209,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["delhi", "new delhi", "ncr"],
  },
  {
    name: "Gurugram",
    district: "Gurugram",
    state: "Haryana",
    lat: 28.4595,
    lng: 77.0266,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["gurgaon", "cyber city", "dlf cyber city"],
  },
  {
    name: "Noida",
    district: "Gautam Buddha Nagar",
    state: "Uttar Pradesh",
    lat: 28.5355,
    lng: 77.391,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["greater noida", "sector 62", "noida sector 62"],
  },
  {
    name: "Kolkata",
    district: "Kolkata",
    state: "West Bengal",
    lat: 22.5726,
    lng: 88.3639,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["calcutta", "salt lake", "sector v", "new town"],
  },
  {
    name: "Ahmedabad",
    district: "Ahmedabad",
    state: "Gujarat",
    lat: 23.0225,
    lng: 72.5714,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["gift city", "gandhinagar", "sg highway"],
  },
  {
    name: "Coimbatore",
    district: "Coimbatore",
    state: "Tamil Nadu",
    lat: 11.0168,
    lng: 76.9558,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["cbe", "tidel park coimbatore"],
  },
  {
    name: "Mysuru",
    district: "Mysuru",
    state: "Karnataka",
    lat: 12.2958,
    lng: 76.6394,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["mysore", "hebbal"],
  },
  {
    name: "Mangaluru",
    district: "Dakshina Kannada",
    state: "Karnataka",
    lat: 12.9141,
    lng: 74.856,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["mangalore"],
  },
  {
    name: "Jaipur",
    district: "Jaipur",
    state: "Rajasthan",
    lat: 26.9124,
    lng: 75.7873,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["mahindra world city"],
  },
  {
    name: "Chandigarh",
    district: "Chandigarh",
    state: "Chandigarh",
    lat: 30.7333,
    lng: 76.7794,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["mohali", "panchkula", "tricity"],
  },
  {
    name: "Indore",
    district: "Indore",
    state: "Madhya Pradesh",
    lat: 22.7196,
    lng: 75.8577,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["crystal it park"],
  },
  {
    name: "Bhubaneswar",
    district: "Khordha",
    state: "Odisha",
    lat: 20.2961,
    lng: 85.8245,
    kind: "major_it_hub",
    category: "major_it_hub",
    aliases: ["infocity"],
  },
];

export const KERALA_PLACES: IndiaPlace[] = [
  // All 14 Kerala District Headquarters
  {
    name: "Thiruvananthapuram",
    district: "Thiruvananthapuram",
    state: "Kerala",
    lat: 8.5241,
    lng: 76.9366,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["trivandrum", "tvm"],
  },
  {
    name: "Kollam",
    district: "Kollam",
    state: "Kerala",
    lat: 8.8932,
    lng: 76.6141,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["quilon"],
  },
  {
    name: "Pathanamthitta",
    district: "Pathanamthitta",
    state: "Kerala",
    lat: 9.2648,
    lng: 76.787,
    kind: "district_hq",
    category: "kerala_city",
  },
  {
    name: "Alappuzha",
    district: "Alappuzha",
    state: "Kerala",
    lat: 9.4981,
    lng: 76.3388,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["alleppey"],
  },
  {
    name: "Kottayam",
    district: "Kottayam",
    state: "Kerala",
    lat: 9.5916,
    lng: 76.5222,
    kind: "district_hq",
    category: "kerala_city",
  },
  {
    name: "Idukki",
    district: "Idukki",
    state: "Kerala",
    lat: 9.8498,
    lng: 76.9685,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["painavu", "cheruthoni"],
  },
  {
    name: "Kochi",
    district: "Ernakulam",
    state: "Kerala",
    lat: 9.9816,
    lng: 76.2999,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["ernakulam", "cochin"],
  },
  {
    name: "Thrissur",
    district: "Thrissur",
    state: "Kerala",
    lat: 10.5276,
    lng: 76.2144,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["trichur"],
  },
  {
    name: "Palakkad",
    district: "Palakkad",
    state: "Kerala",
    lat: 10.7867,
    lng: 76.6548,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["palghat"],
  },
  {
    name: "Malappuram",
    district: "Malappuram",
    state: "Kerala",
    lat: 11.051,
    lng: 76.0711,
    kind: "district_hq",
    category: "kerala_city",
  },
  {
    name: "Kozhikode",
    district: "Kozhikode",
    state: "Kerala",
    lat: 11.2588,
    lng: 75.7804,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["calicut"],
  },
  {
    name: "Wayanad",
    district: "Wayanad",
    state: "Kerala",
    lat: 11.6103,
    lng: 76.0828,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["kalpetta"],
  },
  {
    name: "Kannur",
    district: "Kannur",
    state: "Kerala",
    lat: 11.8745,
    lng: 75.3704,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["cannanore"],
  },
  {
    name: "Kasaragod",
    district: "Kasaragod",
    state: "Kerala",
    lat: 12.4996,
    lng: 74.9869,
    kind: "district_hq",
    category: "kerala_city",
    aliases: ["kasargod"],
  },

  // Major Towns & IT Parks across Kerala (total 41 Kerala places)
  {
    name: "Manjeri",
    district: "Malappuram",
    state: "Kerala",
    lat: 11.1202,
    lng: 76.1199,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Perinthalmanna",
    district: "Malappuram",
    state: "Kerala",
    lat: 10.9768,
    lng: 76.2267,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Tirur",
    district: "Malappuram",
    state: "Kerala",
    lat: 10.9167,
    lng: 75.9244,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Kottakkal",
    district: "Malappuram",
    state: "Kerala",
    lat: 11.0005,
    lng: 76.0049,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Nilambur",
    district: "Malappuram",
    state: "Kerala",
    lat: 11.2794,
    lng: 76.2249,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Kondotty",
    district: "Malappuram",
    state: "Kerala",
    lat: 11.1456,
    lng: 75.9636,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Kakkanad",
    district: "Ernakulam",
    state: "Kerala",
    lat: 10.0159,
    lng: 76.3419,
    kind: "it_hub",
    category: "kerala_city",
    aliases: ["infopark", "infopark kochi"],
  },
  {
    name: "Infopark Kochi",
    district: "Ernakulam",
    state: "Kerala",
    lat: 9.9927,
    lng: 76.3536,
    kind: "it_hub",
    category: "kerala_city",
    aliases: ["infopark phase 1", "infopark phase 2"],
  },
  {
    name: "Aluva",
    district: "Ernakulam",
    state: "Kerala",
    lat: 10.1004,
    lng: 76.357,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Kalamassery",
    district: "Ernakulam",
    state: "Kerala",
    lat: 10.0554,
    lng: 76.322,
    kind: "it_hub",
    category: "kerala_city",
    aliases: ["startup mission", "ksum"],
  },
  {
    name: "Angamaly",
    district: "Ernakulam",
    state: "Kerala",
    lat: 10.196,
    lng: 76.386,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Tripunithura",
    district: "Ernakulam",
    state: "Kerala",
    lat: 9.9486,
    lng: 76.3464,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Muvattupuzha",
    district: "Ernakulam",
    state: "Kerala",
    lat: 9.9894,
    lng: 76.579,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Technopark Trivandrum",
    district: "Thiruvananthapuram",
    state: "Kerala",
    lat: 8.5567,
    lng: 76.8819,
    kind: "it_hub",
    category: "kerala_city",
    aliases: ["technopark", "kazhakkoottam"],
  },
  {
    name: "Cyberpark Kozhikode",
    district: "Kozhikode",
    state: "Kerala",
    lat: 11.2422,
    lng: 75.8342,
    kind: "it_hub",
    category: "kerala_city",
    aliases: ["cyberpark", "ul cyberpark"],
  },
  {
    name: "Koratty",
    district: "Thrissur",
    state: "Kerala",
    lat: 10.2647,
    lng: 76.3547,
    kind: "it_hub",
    category: "kerala_city",
    aliases: ["infopark thrissur"],
  },
  {
    name: "Chalakudy",
    district: "Thrissur",
    state: "Kerala",
    lat: 10.307,
    lng: 76.334,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Guruvayur",
    district: "Thrissur",
    state: "Kerala",
    lat: 10.594,
    lng: 76.0369,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Thalassery",
    district: "Kannur",
    state: "Kerala",
    lat: 11.7491,
    lng: 75.489,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Payyanur",
    district: "Kannur",
    state: "Kerala",
    lat: 12.1056,
    lng: 75.2058,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Pala",
    district: "Kottayam",
    state: "Kerala",
    lat: 9.713,
    lng: 76.6836,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Thodupuzha",
    district: "Idukki",
    state: "Kerala",
    lat: 9.8959,
    lng: 76.7184,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Cherthala",
    district: "Alappuzha",
    state: "Kerala",
    lat: 9.6838,
    lng: 76.336,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Kayamkulam",
    district: "Alappuzha",
    state: "Kerala",
    lat: 9.1748,
    lng: 76.5013,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Attingal",
    district: "Thiruvananthapuram",
    state: "Kerala",
    lat: 8.696,
    lng: 76.8152,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Neyyattinkara",
    district: "Thiruvananthapuram",
    state: "Kerala",
    lat: 8.4027,
    lng: 77.087,
    kind: "town",
    category: "kerala_city",
  },
  {
    name: "Varkala",
    district: "Thiruvananthapuram",
    state: "Kerala",
    lat: 8.7379,
    lng: 76.7163,
    kind: "town",
    category: "kerala_city",
  },
];

export const INDIA_PLACES: IndiaPlace[] = [
  ...MAJOR_INDIA_IT_HUBS,
  ...KERALA_PLACES,
];

const FEATURED_KERALA_CITY_NAMES = [
  "Kochi",
  "Thiruvananthapuram",
  "Kozhikode",
  "Thrissur",
  "Malappuram",
  "Manjeri",
  "Kannur",
  "Kottayam",
  "Kollam",
  "Palakkad",
  "Alappuzha",
];

export function matchPlaceByQuery(query: string): IndiaPlace | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  // 1. Exact name or alias match
  const exact = INDIA_PLACES.find(
    (p) =>
      p.name.toLowerCase() === q ||
      p.aliases?.some((a) => a.toLowerCase() === q)
  );
  if (exact) return exact;

  // 2. Prefix match (require >= 3 chars so partial typing doesn't jump prematurely)
  if (q.length < 3) return null;

  const prefix = INDIA_PLACES.find(
    (p) =>
      p.name.toLowerCase().startsWith(q) ||
      p.aliases?.some((a) => a.toLowerCase().startsWith(q))
  );
  if (prefix) return prefix;

  // 3. Substring match on name, alias, district, or state
  return (
    INDIA_PLACES.find(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.state.toLowerCase().includes(q) ||
        p.aliases?.some((a) => a.toLowerCase().includes(q) || q.includes(a))
    ) ?? null
  );
}

function suggestPlaces(query: string, limit = 8): IndiaPlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: Array<{ place: IndiaPlace; score: number }> = [];
  for (const p of INDIA_PLACES) {
    const nameLow = p.name.toLowerCase();
    const aliasMatch = p.aliases?.some((a) => a.toLowerCase().includes(q));
    const prefixMatch =
      nameLow.startsWith(q) || p.aliases?.some((a) => a.toLowerCase().startsWith(q));
    const textMatch =
      nameLow.includes(q) ||
      p.district.toLowerCase().includes(q) ||
      p.state.toLowerCase().includes(q) ||
      aliasMatch;
    if (!textMatch) continue;
    const score =
      (nameLow === q ? 100 : prefixMatch ? 50 : 10) +
      (p.category === "major_it_hub" ? 5 : 0);
    scored.push({ place: p, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.place);
}

export function suggestCategorizedPlaces(
  query: string,
  limitPerGroup = 8
): { majorHubs: IndiaPlace[]; keralaCities: IndiaPlace[] } {
  const q = query.trim().toLowerCase();
  if (!q) {
    const majorHubs = MAJOR_INDIA_IT_HUBS.slice(0, 13);
    const featuredKerala = FEATURED_KERALA_CITY_NAMES.map((name) =>
      KERALA_PLACES.find((p) => p.name === name)
    ).filter((p): p is IndiaPlace => Boolean(p));
    return {
      majorHubs,
      keralaCities: featuredKerala,
    };
  }

  const matched = suggestPlaces(q, limitPerGroup * 2);
  return {
    majorHubs: matched
      .filter((p) => p.category === "major_it_hub")
      .slice(0, limitPerGroup),
    keralaCities: matched
      .filter((p) => p.category === "kerala_city")
      .slice(0, limitPerGroup),
  };
}
