import { useEffect, useState } from 'react';
import {
  CANONICAL_CATALOG,
  CanonicalSku,
  CatalogOffer,
  CatalogPlatformKey,
} from '../poc/catalog';

export type BucketRecurrence =
  | 'One-time'
  | 'Weekly'
  | 'Bi-weekly'
  | 'Monthly'
  | 'Quarterly';

export interface LinkedRxDoc {
  id: string;
  title: string;
  doctor: string;
  member: string;
  date: string;
  nextReminder: string;
  fileName: string;
}

export interface CarePickedEntry {
  sku: CanonicalSku;
  offer: CatalogOffer;
  qty: number;
  fromRx?: boolean;
}

interface CareSetupState {
  onboardingDone: boolean;
  selectedPlatforms: Record<CatalogPlatformKey, boolean>;
  pickedEntries: CarePickedEntry[];
  medicineRecurrence: BucketRecurrence;
  groceryRecurrence: BucketRecurrence;
  linkedRx: LinkedRxDoc | null;
}

const SAMPLE_RX: LinkedRxDoc = {
  id: 'rx-kulkarni-dec26',
  title: 'BP & Diabetes Prescription',
  doctor: 'Dr. Kulkarni (Cardio)',
  member: 'Appa',
  date: '14 Dec 2026',
  nextReminder: '21 Jan 2027 (3d before refill)',
  fileName: 'Appa_Rx_DrKulkarni_Dec2026.pdf',
};

const DEFAULT_STATE: CareSetupState = {
  onboardingDone: false,
  selectedPlatforms: {
    tata_1mg: true,
    amazon_pharmacy: true,
    apollo: false,
    blinkit: false,
  },
  pickedEntries: [],
  medicineRecurrence: 'Monthly',
  groceryRecurrence: 'Weekly',
  linkedRx: null,
};

let currentState: CareSetupState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

const emit = () => {
  listeners.forEach((fn) => fn());
};

export const useCareSetup = () => {
  const [state, setState] = useState<CareSetupState>(currentState);

  useEffect(() => {
    const sync = () => setState({ ...currentState });
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const setOnboardingDone = (done: boolean) => {
    currentState = { ...currentState, onboardingDone: done };
    emit();
  };

  const togglePlatform = (key: CatalogPlatformKey) => {
    currentState = {
      ...currentState,
      selectedPlatforms: {
        ...currentState.selectedPlatforms,
        [key]: !currentState.selectedPlatforms[key],
      },
    };
    emit();
  };

  const setMedicineRecurrence = (rec: BucketRecurrence) => {
    currentState = { ...currentState, medicineRecurrence: rec };
    emit();
  };

  const setGroceryRecurrence = (rec: BucketRecurrence) => {
    currentState = { ...currentState, groceryRecurrence: rec };
    emit();
  };

  const addOrSelectOffer = (
    sku: CanonicalSku,
    offer: CatalogOffer,
    qty?: number,
    fromRx = false
  ) => {
    const idx = currentState.pickedEntries.findIndex((e) => e.sku.id === sku.id);
    const next = [...currentState.pickedEntries];
    if (idx >= 0) {
      next[idx] = { ...next[idx], offer, fromRx: next[idx].fromRx || fromRx };
    } else {
      next.push({ sku, offer, qty: qty ?? sku.defaultQty ?? 1, fromRx });
    }
    currentState = { ...currentState, pickedEntries: next };
    emit();
  };

  const updatePickedQty = (skuId: string, delta: number) => {
    const next = currentState.pickedEntries
      .map((e) => (e.sku.id === skuId ? { ...e, qty: e.qty + delta } : e))
      .filter((e) => e.qty > 0);
    currentState = { ...currentState, pickedEntries: next };
    emit();
  };

  const removePickedEntry = (skuId: string) => {
    currentState = {
      ...currentState,
      pickedEntries: currentState.pickedEntries.filter((e) => e.sku.id !== skuId),
    };
    emit();
  };

  const replacePickedEntry = (oldSkuId: string, newEntry: CarePickedEntry) => {
    const withoutOld = currentState.pickedEntries.filter((e) => e.sku.id !== oldSkuId);
    const next = withoutOld.some((e) => e.sku.id === newEntry.sku.id)
      ? withoutOld
      : [...withoutOld, newEntry];
    currentState = { ...currentState, pickedEntries: next };
    emit();
  };

  /**
   * Simulates deriving medicines, quantities & monthly recurrence directly from
   * a single uploaded prescription so the user never uploads twice.
   */
  const deriveFromPrescription = () => {
    const rxIds = [
      { id: 'sku_telma_40_15', qty: 2 },
      { id: 'sku_accuchek_50', qty: 1 },
    ];
    const nextEntries = [...currentState.pickedEntries];
    rxIds.forEach(({ id, qty }) => {
      const sku = CANONICAL_CATALOG.find((s) => s.id === id);
      if (!sku) return;
      const preferred = sku.offers.filter(
        (o) => currentState.selectedPlatforms[o.platform]
      );
      const bestOffer =
        [...(preferred.length > 0 ? preferred : sku.offers)].sort(
          (a, b) => a.price - b.price
        )[0];
      if (!bestOffer) return;
      const existingIdx = nextEntries.findIndex((e) => e.sku.id === sku.id);
      if (existingIdx >= 0) {
        nextEntries[existingIdx] = {
          ...nextEntries[existingIdx],
          qty,
          fromRx: true,
        };
      } else {
        nextEntries.push({ sku, offer: bestOffer, qty, fromRx: true });
      }
    });

    currentState = {
      ...currentState,
      linkedRx: SAMPLE_RX,
      medicineRecurrence: 'Monthly',
      pickedEntries: nextEntries,
    };
    emit();
  };

  const clearLinkedRx = () => {
    currentState = { ...currentState, linkedRx: null };
    emit();
  };

  return {
    onboardingDone: state.onboardingDone,
    selectedPlatforms: state.selectedPlatforms,
    pickedEntries: state.pickedEntries,
    medicineRecurrence: state.medicineRecurrence,
    groceryRecurrence: state.groceryRecurrence,
    linkedRx: state.linkedRx,
    setOnboardingDone,
    togglePlatform,
    setMedicineRecurrence,
    setGroceryRecurrence,
    addOrSelectOffer,
    updatePickedQty,
    removePickedEntry,
    replacePickedEntry,
    deriveFromPrescription,
    clearLinkedRx,
  };
};
