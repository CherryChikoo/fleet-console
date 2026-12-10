// The fictional fleet: a Bengaluru last-mile and line-haul operator with two depots.
// Coordinates are real locations on or next to the road network; routes between them
// are fetched from OSRM so every trip follows actual roads.

export interface Place {
  id: string
  name: string
  lat: number
  lng: number
}

const place = (id: string, name: string, lat: number, lng: number): Place => ({ id, name, lat, lng })

export const DEPOTS = {
  peenya: place('peenya', 'Peenya Depot', 13.0291, 77.5196),
  ecity: place('ecity', 'Electronic City Hub', 12.8458, 77.6605),
} as const

// Delivery drop points served from each depot.
export const ZONES: Record<'north' | 'south', Place[]> = {
  north: [
    place('rajajinagar', 'Rajajinagar', 12.9911, 77.5527),
    place('malleshwaram', 'Malleshwaram', 13.0031, 77.5704),
    place('yeshwanthpur', 'Yeshwanthpur APMC', 13.0262, 77.5434),
    place('hebbal', 'Hebbal', 13.0354, 77.5971),
    place('mathikere', 'Mathikere', 13.0330, 77.5634),
    place('basaveshwaranagar', 'Basaveshwaranagar', 12.9937, 77.5375),
    place('jalahalli', 'Jalahalli Cross', 13.0441, 77.5345),
    place('vijayanagar', 'Vijayanagar', 12.9716, 77.5373),
    place('rtnagar', 'RT Nagar', 13.0217, 77.5951),
    place('sadashivanagar', 'Sadashivanagar', 13.0070, 77.5795),
  ],
  south: [
    place('hsr', 'HSR Layout', 12.9116, 77.6474),
    place('koramangala', 'Koramangala', 12.9352, 77.6245),
    place('btm', 'BTM Layout', 12.9166, 77.6101),
    place('bellandur', 'Bellandur', 12.9262, 77.6762),
    place('bommanahalli', 'Bommanahalli', 12.9031, 77.6243),
    place('jpnagar', 'JP Nagar', 12.9063, 77.5857),
    place('marathahalli', 'Marathahalli', 12.9569, 77.7011),
    place('indiranagar', 'Indiranagar', 12.9719, 77.6412),
    place('sarjapur', 'Sarjapur Road', 12.9110, 77.6855),
    place('silkboard', 'Silk Board', 12.9177, 77.6233),
  ],
}

// Line-haul destinations, reached over national highways.
export const LINEHAUL: Place[] = [
  place('nelamangala', 'Nelamangala Warehouse', 13.0975, 77.3936),
  place('hoskote', 'Hoskote Logistics Park', 13.0707, 77.7982),
  place('kia', 'KIA Air Cargo Terminal', 13.1906, 77.7081),
  place('attibele', 'Attibele Warehouse', 12.7787, 77.7710),
]

export interface Driver {
  key: string
  fullName: string
  phone: string
  license: string
  /** Multiplier on cruising speed; above ~1.08 the driver will exceed the limit on highways. */
  aggression: number
  /** Probability that the driver leaves the engine running through a delivery stop. */
  idleProne: number
}

export const DRIVERS: Driver[] = [
  { key: 'ravi', fullName: 'Ravi Kumar', phone: '+91 98450 21734', license: 'KA0120140012873', aggression: 1.0, idleProne: 0.08 },
  { key: 'suresh', fullName: 'Suresh Gowda', phone: '+91 99001 48265', license: 'KA0420120034519', aggression: 0.97, idleProne: 0.55 },
  { key: 'imran', fullName: 'Imran Pasha', phone: '+91 97418 63027', license: 'KA0520160045122', aggression: 1.02, idleProne: 0.1 },
  { key: 'manjunath', fullName: 'Manjunath R', phone: '+91 98861 30458', license: 'KA0220110067740', aggression: 0.95, idleProne: 0.12 },
  { key: 'venkatesh', fullName: 'Venkatesh Naidu', phone: '+91 96320 77519', license: 'KA5120150023386', aggression: 1.0, idleProne: 0.15 },
  { key: 'prakash', fullName: 'Prakash Shetty', phone: '+91 99860 15342', license: 'KA0320130078215', aggression: 1.06, idleProne: 0.1 },
  { key: 'arun', fullName: 'Arun Raj', phone: '+91 90080 64271', license: 'KA0120170031948', aggression: 0.96, idleProne: 0.2 },
  { key: 'salim', fullName: 'Mohammed Salim', phone: '+91 98455 92036', license: 'KA0420100052271', aggression: 0.96, idleProne: 0.1 },
  { key: 'kiran', fullName: 'Kiran Reddy', phone: '+91 97393 41785', license: 'KA5320180014603', aggression: 1.09, idleProne: 0.1 },
  { key: 'naveen', fullName: 'Naveen Kumar', phone: '+91 99459 28613', license: 'KA0120190046357', aggression: 1.0, idleProne: 0.12 },
  { key: 'santosh', fullName: 'Santosh Patil', phone: '+91 96866 50324', license: 'KA2220120088109', aggression: 1.01, idleProne: 0.1 },
  { key: 'deepak', fullName: 'Deepak Hegde', phone: '+91 98804 37962', license: 'KA0520140029574', aggression: 0.99, idleProne: 0.1 },
]

export type Duty = 'city-north' | 'city-south' | 'linehaul'

/** What the vehicle must be doing at the snapshot time, so the dashboard has a story to tell. */
export type Scenario =
  | { kind: 'moving'; minOverspeedToday?: number }
  | { kind: 'parked' }
  | { kind: 'long-idle' }
  | { kind: 'offline'; silentForMin: number }
  | { kind: 'any' }

export interface VehicleSpec {
  key: string
  label: string
  registration: string
  make: string
  model: string
  type: 'van' | 'pickup' | 'truck'
  powertrain: 'diesel' | 'cng' | 'ev'
  duty: Duty
  driver: string
  /** km/h the vehicle can physically sustain. */
  topSpeedKmh: number
  /** Litres (or kg CNG) of tank, or kWh of battery. */
  energyCapacity: number
  /** Litres, kg or kWh per 100 km while driving. */
  consumptionPer100Km: number
  /** Fuel or charge level the scenario forces at snapshot time. */
  energyAtSnapshot?: number
  scenario: Scenario
}

export const VEHICLES: VehicleSpec[] = [
  { key: 'van01', label: 'Van 01', registration: 'KA-01-AK-4821', make: 'Tata', model: 'Ace Gold', type: 'van', powertrain: 'diesel', duty: 'city-north', driver: 'ravi', topSpeedKmh: 75, energyCapacity: 30, consumptionPer100Km: 6.8, scenario: { kind: 'moving' } },
  { key: 'van02', label: 'Van 02', registration: 'KA-01-AM-7305', make: 'Mahindra', model: 'Supro', type: 'van', powertrain: 'diesel', duty: 'city-north', driver: 'suresh', topSpeedKmh: 80, energyCapacity: 33, consumptionPer100Km: 7.4, scenario: { kind: 'long-idle' } },
  { key: 'van03', label: 'Van 03', registration: 'KA-05-MN-2290', make: 'Maruti Suzuki', model: 'Eeco Cargo', type: 'van', powertrain: 'cng', duty: 'city-north', driver: 'imran', topSpeedKmh: 85, energyCapacity: 9, consumptionPer100Km: 2.6, scenario: { kind: 'offline', silentForMin: 192 } },
  { key: 'ev04', label: 'EV 04', registration: 'KA-51-AB-6618', make: 'Tata', model: 'Ace EV', type: 'van', powertrain: 'ev', duty: 'city-north', driver: 'manjunath', topSpeedKmh: 70, energyCapacity: 21.3, consumptionPer100Km: 13.5, energyAtSnapshot: 16, scenario: { kind: 'parked' } },
  { key: 'ev05', label: 'EV 05', registration: 'KA-51-AC-1147', make: 'Tata', model: 'Ace EV', type: 'van', powertrain: 'ev', duty: 'city-south', driver: 'venkatesh', topSpeedKmh: 70, energyCapacity: 21.3, consumptionPer100Km: 13.5, scenario: { kind: 'moving' } },
  { key: 'trk06', label: 'Truck 06', registration: 'KA-02-AF-9034', make: 'Tata', model: '407 Gold', type: 'truck', powertrain: 'diesel', duty: 'linehaul', driver: 'prakash', topSpeedKmh: 80, energyCapacity: 60, consumptionPer100Km: 13.5, scenario: { kind: 'any' } },
  { key: 'trk07', label: 'Truck 07', registration: 'KA-02-AG-3378', make: 'Eicher', model: 'Pro 2059', type: 'truck', powertrain: 'diesel', duty: 'linehaul', driver: 'arun', topSpeedKmh: 85, energyCapacity: 90, consumptionPer100Km: 16, energyAtSnapshot: 7, scenario: { kind: 'parked' } },
  { key: 'pk08', label: 'Pickup 08', registration: 'KA-04-AN-5512', make: 'Ashok Leyland', model: 'Dost+', type: 'pickup', powertrain: 'diesel', duty: 'city-south', driver: 'salim', topSpeedKmh: 85, energyCapacity: 40, consumptionPer100Km: 8.2, scenario: { kind: 'parked' } },
  { key: 'pk09', label: 'Pickup 09', registration: 'KA-03-AH-8846', make: 'Mahindra', model: 'Bolero Pik-Up', type: 'pickup', powertrain: 'diesel', duty: 'city-north', driver: 'naveen', topSpeedKmh: 95, energyCapacity: 60, consumptionPer100Km: 9.5, scenario: { kind: 'parked' } },
  { key: 'trk10', label: 'Truck 10', registration: 'KA-53-AD-2207', make: 'BharatBenz', model: '1217C', type: 'truck', powertrain: 'diesel', duty: 'linehaul', driver: 'kiran', topSpeedKmh: 102, energyCapacity: 160, consumptionPer100Km: 21, scenario: { kind: 'moving', minOverspeedToday: 3 } },
  { key: 'van11', label: 'Van 11', registration: 'KA-01-AP-6650', make: 'Maruti Suzuki', model: 'Super Carry', type: 'van', powertrain: 'cng', duty: 'city-south', driver: 'santosh', topSpeedKmh: 80, energyCapacity: 7.5, consumptionPer100Km: 2.4, scenario: { kind: 'any' } },
  { key: 'ev12', label: 'EV 12', registration: 'KA-51-AE-4093', make: 'Euler', model: 'Storm EV', type: 'van', powertrain: 'ev', duty: 'city-south', driver: 'deepak', topSpeedKmh: 80, energyCapacity: 37, consumptionPer100Km: 17, scenario: { kind: 'moving' } },
]
