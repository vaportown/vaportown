// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Each link identifies the office. Coordinates place a sign on the campus,
// not necessarily at the postal entrance. Use Santa Clara parcel centroids,
// San Mateo address points, and Census address ranges (AMD and PayPal).
// https://maps.santaclaracounty.gov/server/rest/services/property/SCCProperty/MapServer/0
// https://gis.smcgov.org/maps2/rest/services/ISD/county_san_mateo_address_locator/GeocodeServer
// https://geocoding.geo.census.gov/geocoder/
export const campuses = [
  {
    name: "Apple", address: "1 Apple Park Way", area: "Cupertino",
    // Centre of the ring. https://www.wikidata.org/wiki/Q312
    lon: -122.008968, lat: 37.334642,
    source: "https://www.apple.com/contact/",
  },
  {
    name: "Google", address: "1600 Amphitheatre Parkway", area: "Mountain View",
    lon: -122.084353, lat: 37.422054,
    source: "https://about.google/company-info/locations/",
  },
  {
    name: "NVIDIA", address: "2788 San Tomas Expressway", area: "Santa Clara",
    lon: -121.967243, lat: 37.371685,
    source: "https://www.nvidia.com/en-gb/contact/",
  },
  {
    name: "Meta", address: "1 Meta Way", area: "Menlo Park",
    lon: -122.166968, lat: 37.480671,
    source: "https://www.sec.gov/Archives/edgar/data/1326801/000162828026003942/meta-20251231.htm",
  },
  {
    name: "Netflix", address: "121 Albright Way", area: "Los Gatos",
    lon: -121.963895, lat: 37.256996,
    source: "https://help.netflix.com/en/node/134094",
  },
  {
    name: "Adobe", address: "345 Park Avenue", area: "San Jose",
    lon: -121.894326, lat: 37.330621,
    source: "https://www.adobe.com/about-adobe/contact.html",
  },
  {
    name: "Intel", address: "2200 Mission College Boulevard", area: "Santa Clara",
    lon: -121.963959, lat: 37.386238,
    source: "https://www.intel.com/content/www/us/en/support/articles/000014986/programs/intel-corporation.html",
  },
  {
    name: "AMD", address: "2485 Augustine Drive", area: "Santa Clara",
    lon: -121.971777, lat: 37.382307,
    source: "https://ir.amd.com/contacts-faq/contacts",
  },
  {
    name: "PayPal", address: "2211 North First Street", area: "San Jose",
    lon: -121.921679, lat: 37.377795,
    source: "https://www.paypal.com/us/webapps/mpp/licenses",
  },
  {
    name: "eBay", address: "2025 Hamilton Avenue", area: "San Jose",
    lon: -121.926633, lat: 37.295388,
    source: "https://www.ebayinc.com/company/contact-us/",
  },
  {
    name: "Tesla", address: "1501 Page Mill Road", area: "Palo Alto",
    lon: -122.148073, lat: 37.411891,
    source: "https://www.tesla.com/contact",
  },
  {
    name: "Cisco", address: "3098 Olsen Drive", area: "San Jose",
    lon: -121.949323, lat: 37.318787,
    source: "https://www.cisco.com/site/us/en/about/index.html",
  },
  {
    name: "Oracle", address: "500 Oracle Parkway", area: "Redwood Shores",
    lon: -122.262102, lat: 37.531170,
    source: "https://www.oracle.com/corporate/contact/field-offices/",
  },
  {
    name: "Yahoo", address: "680 Folsom Street", area: "SoMa",
    // DataSF footprint 742, beside the geocoded street address.
    lon: -122.398553, lat: 37.784607,
    source: "https://www.sfchronicle.com/sf/article/s-f-yahoo-office-macy-s-19322800.php",
  },
  {
    name: "Zoom", address: "55 Almaden Boulevard", area: "San Jose",
    lon: -121.894824, lat: 37.332877,
    source: "https://www.zoom.com/en/trust/grievance-officer/",
  },
] as const;
