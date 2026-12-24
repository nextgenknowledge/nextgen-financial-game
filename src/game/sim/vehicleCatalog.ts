import vehiclesData from '@/data/shop/vehicles.json';

export type VehicleType = 'bike' | 'scooter' | 'car' | 'boat' | 'plane' | 'kart' | 'heli' | 'sleigh' | 'reindeer';
/** The seaplane and the helicopter: they fly, take off from airfields and fly between cities. */
export const flies = (t: string | undefined) => t === 'plane' || t === 'heli';
/**
 * Anything that can leave the ground: the aircraft, plus the Winter Festival's sleigh and reindeer.
 * Those two take off and land anywhere but stay in the city they're in (no trips between cities).
 */
export const airborne = (t: string | undefined) => flies(t) || t === 'sleigh' || t === 'reindeer';
/** How high the reindeer can fly: over lamp posts, trees and the low shops, but not the towers. */
export const REINDEER_CEILING = 16;

export interface VehicleDef {
  id: string;
  name: string;
  type: VehicleType;
  price: number;
  topSpeed: number;
  accel: number;
  turn: number;
  depreciation: number;
  upkeep: number;
  color: string;
  icon: string;
  happiness: number;
  blurb: string;
  leaseable?: boolean;
  /** Career title that opens it (src/game/progress/title.ts). */
  unlockTitle?: number;
  /** Only for saves from before titles. */
  unlockLevel?: number;
  repairRisk?: number;
  bizBoost?: number;
  /** Limited edition: free to claim, but only during this event (see limitedOpen). */
  limited?: 'winter';
  /** Can do handbrake drifts (Space + steer at speed; see drift.ts). */
  drift?: boolean;
}

export const VEHICLES = vehiclesData.items as VehicleDef[];
const BY_ID = new Map(VEHICLES.map((v) => [v.id, v]));
export const RENTAL_SCOOTER: VehicleDef = { ...BY_ID.get('scooter')!, id: 'rental-scooter', name: 'Delivery Scooter', color: '#e1553f', price: 0 };

export function vehicleDef(id: string): VehicleDef | undefined {
  return id === 'rental-scooter' ? RENTAL_SCOOTER : BY_ID.get(id);
}
