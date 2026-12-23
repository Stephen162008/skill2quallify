export interface RoleTradePreset {
  keywords: string[];
  occupations: string[];
  organisations: string[];
}

export const ROLE_TRADE_PRESETS: RoleTradePreset[] = [
  {
    keywords: ['electric', 'wireman', 'wiring', 'lineman', 'panel', 'switchboard'],
    occupations: [
      'Domestic Electrical Wiring & Maintenance',
      'Industrial Electrical & Automation',
      'Electrical Assistant / Wireman Helper',
      'Distribution Board & Panel Technician',
      'Household Electrical Appliance Repair',
      'Solar PV Electrical Installation',
    ],
    organisations: [
      'Self-employed / Independent Electrician',
      'Local Electrical Contractor',
      'Residential Maintenance / Housing Society',
      'Construction Site / Civil Builder',
      'Industrial Plant / Factory Maintenance',
      'Local Electrical Shop / Apprenticeship Master',
      'Appliance Service Centre',
    ],
  },
  {
    keywords: ['tailor', 'sew', 'stitch', 'garment', 'darzi', 'boutique', 'apparel'],
    occupations: [
      'Self Employed Tailor (Garment Stitching & Alterations)',
      'Industrial Sewing Machine Operator',
      'Pattern Drafting & Fabric Cutting',
      'Boutique & Custom Dressmaking',
      'Garment Inspection & Finishing',
    ],
    organisations: [
      'Self-employed / Home Tailoring Unit',
      'Local Tailoring Shop',
      'Boutique / Fashion Studio',
      'Garment Manufacturing Factory / Export House',
      'Apprenticeship under Master Tailor',
    ],
  },
  {
    keywords: ['plumb', 'pipe', 'sanitary', 'water', 'drainage'],
    occupations: [
      'Plumber – General Installation & Maintenance',
      'Residential Sanitary & Water Supply Piping',
      'Commercial Plumbing & Drainage Systems',
      'Assistant Plumber / Pipe Fitter',
    ],
    organisations: [
      'Self-employed / Independent Plumber',
      'Local Plumbing Contractor',
      'Construction Site / Builder',
      'Facility / Apartment Maintenance Team',
      'Hardware & Sanitary Shop Apprenticeship',
    ],
  },
  {
    keywords: ['weld', 'fabricat', 'metal', 'arc', 'mig', 'tig', 'fitter'],
    occupations: [
      'Arc & Metal Fabrication Welder',
      'MIG / TIG Welding Technician',
      'Structural Steel & Gate Fabrication',
      'Sheet Metal & Fitter Assistant',
    ],
    organisations: [
      'Local Fabrication & Welding Workshop',
      'Self-employed Fabrication Unit',
      'Industrial Manufacturing Plant',
      'Construction / Structural Steel Contractor',
      'Shipyard / Heavy Engineering Workshop',
    ],
  },
  {
    keywords: ['auto', 'mechanic', 'motor', 'vehicle', 'bike', 'car', 'two wheeler', 'four wheeler'],
    occupations: [
      'Two-Wheeler Service & Repair Technician',
      'Four-Wheeler Automotive Service Technician',
      'Auto Electrical & Battery Technician',
      'Diesel Engine & Commercial Vehicle Mechanic',
    ],
    organisations: [
      'Independent Auto Garage / Workshop',
      'Authorised Vehicle Service Centre',
      'Self-employed Roadside / Mobile Mechanic',
      'Fleet & Transport Maintenance Depot',
    ],
  },
  {
    keywords: ['carpent', 'wood', 'furniture', 'interior'],
    occupations: [
      'Wooden Furniture & Cabinetry Carpenter',
      'Construction Shuttering & Site Carpenter',
      'Modular Interior & Wood Finishing',
    ],
    organisations: [
      'Self-employed Carpenter',
      'Local Furniture Workshop',
      'Interior Design & Fit-out Contractor',
      'Construction Site Contractor',
    ],
  },
  {
    keywords: ['ac', 'hvac', 'refrigerat', 'cooling', 'fridge'],
    occupations: [
      'AC & Refrigeration Service Technician',
      'Split & Window AC Installation & Repair',
      'Commercial HVAC Maintenance',
    ],
    organisations: [
      'Self-employed AC Technician',
      'Local AC & Appliance Repair Shop',
      'Authorised Cooling Service Centre',
      'Commercial Facility Maintenance Team',
    ],
  },
  {
    keywords: ['solar', 'pv', 'photovoltaic'],
    occupations: [
      'Solar PV System Installer (Suryamitra)',
      'Rooftop Solar Mounting & Electrical Technician',
      'Solar O&M Maintenance Technician',
    ],
    organisations: [
      'Solar EPC Contractor',
      'Self-employed Solar Installer',
      'Renewable Energy Service Company',
    ],
  },
  {
    keywords: ['mason', 'brick', 'plaster', 'tile', 'construct', 'paint'],
    occupations: [
      'General Mason (Brickwork & Plastering)',
      'Tile & Marble Layer',
      'Building Painter & Wall Finishing',
      'Bar Bender & Steel Fixer',
    ],
    organisations: [
      'Local Civil Contractor',
      'Construction Site / Real Estate Builder',
      'Self-employed / Daily-Wage Skilled Worker',
    ],
  },
];

export const DEFAULT_OCCUPATION_OPTIONS = [
  'Domestic Electrical Wiring & Maintenance',
  'Industrial Electrical & Automation',
  'Self Employed Tailor (Garment Stitching)',
  'Plumber – General Installation & Maintenance',
  'Arc & Metal Fabrication Welder',
  'Automotive Service Technician',
  'Carpenter & Woodwork',
  'AC & Refrigeration Technician',
  'Solar PV Installer',
  'General Mason / Construction',
];

export const DEFAULT_ORGANISATION_OPTIONS = [
  'Self-employed / Independent Worker',
  'Local Trade Contractor',
  'Local Workshop / Service Shop',
  'Apprenticeship under Master Tradesperson',
  'Construction Site / Builder',
  'Residential Maintenance / Housing Society',
  'Industrial Plant / Factory',
];

export function getPresetsForRole(roleText: string): {
  matched: boolean;
  occupations: string[];
  organisations: string[];
} {
  const q = roleText.trim().toLowerCase();
  if (!q) {
    return {
      matched: false,
      occupations: DEFAULT_OCCUPATION_OPTIONS,
      organisations: DEFAULT_ORGANISATION_OPTIONS,
    };
  }
  for (const preset of ROLE_TRADE_PRESETS) {
    if (preset.keywords.some((kw) => q.includes(kw))) {
      return {
        matched: true,
        occupations: preset.occupations,
        organisations: preset.organisations,
      };
    }
  }
  return {
    matched: false,
    occupations: DEFAULT_OCCUPATION_OPTIONS,
    organisations: DEFAULT_ORGANISATION_OPTIONS,
  };
}
