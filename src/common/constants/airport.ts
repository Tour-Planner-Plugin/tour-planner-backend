// Sri Lanka has effectively one international airport for tourists. Catalog
// imports default arrival pickup + departure dropoff here; users can change
// either later via PATCH /plans/:id.
export const KATUNAYAKE_AIRPORT = {
  name: 'Bandaranaike International Airport',
  address: 'Katunayake, Sri Lanka',
  lat: 7.1808,
  lng: 79.8841,
} as const;
