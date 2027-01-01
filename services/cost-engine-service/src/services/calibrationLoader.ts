import type {
  FeeCalibrationRecord,
  HouseholdCalibration,
} from '@app/flywheel-core';
import { createDatabaseAdapter } from '@app/service-core';

type StoredCalibrationDoc = HouseholdCalibration & { id: string };
type StoredFeeCalDoc = FeeCalibrationRecord & { id: string };

const calibrationDb = createDatabaseAdapter<StoredCalibrationDoc>();
const feeCalDb = createDatabaseAdapter<StoredFeeCalDoc>();

export async function loadCostCalibrationContext(householdId: string): Promise<{
  calibration: HouseholdCalibration | null;
  feeCalibrations: FeeCalibrationRecord[];
}> {
  try {
    const [calibration, feeCalibrations] = await Promise.all([
      calibrationDb.getById(`households/${householdId}/flywheel_calibration`, 'default'),
      feeCalDb.list('flywheel_fee_calibrations'),
    ]);
    return {
      calibration: calibration || null,
      feeCalibrations: feeCalibrations || [],
    };
  } catch {
    return { calibration: null, feeCalibrations: [] };
  }
}
