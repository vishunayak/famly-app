import React, { useEffect, useMemo, useState } from 'react';
import type { GenericSaltAlternative, MedicalRecord, SymptomLogEntry } from '@famly/shared';
import * as Clipboard from 'expo-clipboard';
import { APP_CONFIG, apiClient } from '../../services/apiClient';
import { getActiveDrugPantryAlerts } from '../../services/careIntelligence';
import { buildBatchedGenericWhatsAppDraft } from '../../services/savingsIntelligence';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  RecordCategory,
  RxExtractedMed,
  RxFileAttachment,
  RxSpecialty,
  SavedPrescription,
  useFamlyV1,
} from '../../context/FamlyV1Context';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge, BadgeTone } from '../../components/Badge';
import { Button } from '../../components/Button';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

type NavProp = BottomTabNavigationProp<MainTabParamList, 'HealthTab'>;
type MainSection = 'records' | 'meds';
type RecordFilter = 'active' | 'history' | 'doctor';

const RECORD_CATEGORIES: {
  key: RecordCategory;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  sub: string;
}[] = [
  { key: 'Prescription', icon: 'document-text', color: '#0F766E', bg: '#E6F7F4', sub: 'Doctor Rx & meds' },
  { key: 'Lab Report', icon: 'flask', color: '#B45309', bg: '#FEF3C7', sub: 'Blood, scan, HbA1c' },
  { key: 'Hospital Visit', icon: 'business', color: '#1D4ED8', bg: '#DBEAFE', sub: 'OPD notes & consult' },
  { key: 'Discharge Summary', icon: 'bed', color: '#BE123C', bg: '#FFE4E6', sub: 'In-patient summary' },
  { key: 'Vaccination / Other', icon: 'shield-checkmark', color: '#059669', bg: '#ECFDF5', sub: 'Vaccines & certs' },
];

const CATEGORY_META = Object.fromEntries(
  RECORD_CATEGORIES.map((c) => [c.key, c])
) as Record<RecordCategory, (typeof RECORD_CATEGORIES)[number]>;

const SPECIALTIES: RxSpecialty[] = [
  'Cardiology',
  'Diabetes',
  'Ortho & Bone',
  'General / Viral',
  'Neuro / Eye',
];

const CHANGE_BADGE: Record<
  NonNullable<RxExtractedMed['change']>,
  { label: string; tone: BadgeTone }
> = {
  new: { label: 'New', tone: 'success' },
  updated: { label: 'Updated', tone: 'amber' },
  kept: { label: 'Kept', tone: 'neutral' },
  stopped: { label: 'Replaced', tone: 'coral' },
};

interface RecordPreset {
  id: string;
  label: string;
  category: RecordCategory;
  title: string;
  doctor: string;
  specialty: RxSpecialty;
  files: RxFileAttachment[];
  overrideNote: string;
  extractedMeds: RxExtractedMed[];
}

const UPLOAD_PRESETS: RecordPreset[] = [
  {
    id: 'preset-cardio-followup',
    label: 'Same Doctor Follow-up',
    category: 'Prescription',
    title: 'BP & Cardiac Quarterly Review',
    doctor: 'Dr. S. Kulkarni',
    specialty: 'Cardiology',
    files: [
      { id: 'pf-1', name: 'Kulkarni_Followup_Jan27.pdf', pages: 2, type: 'PDF' },
      { id: 'pf-2', name: 'Echo_Summary_Page2.jpg', pages: 1, type: 'Photo' },
    ],
    overrideNote: 'Updated Telma 40 timing & added Atorva 10mg.',
    extractedMeds: [
      {
        name: 'Telma 40 Tablet',
        dosage: '40 mg • 1 tab',
        timing: 'Morning empty stomach',
        condition: 'BP / Hypertension',
        store: 'tata_1mg',
        change: 'updated',
        previousDosage: '40 mg • Morning after breakfast',
      },
      {
        name: 'Ecosprin 75 Tablet',
        dosage: '75 mg • 1 tab',
        timing: 'Afternoon after lunch',
        condition: 'Cardiac care',
        store: 'tata_1mg',
        change: 'kept',
      },
      {
        name: 'Atorva 10 Tablet',
        dosage: '10 mg • 1 tab',
        timing: 'Night after dinner',
        condition: 'Cholesterol / Cardiac',
        store: 'tata_1mg',
        change: 'new',
      },
    ],
  },
  {
    id: 'preset-cross-doc',
    label: 'Cross-Doctor Overlap',
    category: 'Prescription',
    title: 'Diabetes Second Opinion',
    doctor: 'Dr. R. Mehta',
    specialty: 'Diabetes',
    files: [{ id: 'pf-3', name: 'Mehta_Diabetes_Opinion.pdf', pages: 2, type: 'PDF' }],
    overrideNote: 'Second opinion — compare against active Diabetes records.',
    extractedMeds: [
      {
        name: 'Glycomet GP1 Tablet',
        dosage: '1 tab',
        timing: 'Before breakfast',
        condition: 'Diabetes care',
        store: 'tata_1mg',
        change: 'new',
      },
    ],
  },
  {
    id: 'preset-discharge',
    label: 'Hospital Summary',
    category: 'Discharge Summary',
    title: 'Day-Care Knee Procedure Summary',
    doctor: 'Deenanath Hospital',
    specialty: 'Ortho & Bone',
    files: [{ id: 'pf-4', name: 'Discharge_Summary_2p.pdf', pages: 2, type: 'PDF' }],
    overrideNote: 'Separate orthopedic record — existing meds unchanged.',
    extractedMeds: [],
  },
];

export const HealthV1Screen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RouteProp<MainTabParamList, 'HealthTab'>>();
  const { showToast } = useApp();
  const {
    familyMembers,
    openAddMemberSheet,
    medicines,
    rules,
    orderHistory,
    addMedicine,
    prescriptions,
    addOrOverridePrescription,
    restorePrescription,
    archivePrescription,
    addMedToCart,
  } = useFamlyV1();

  const [selectedMember, setSelectedMember] = useState<string>(
    () => familyMembers[0]?.id || 'all'
  );
  const [section, setSection] = useState<MainSection>('records');
  const [recordFilter, setRecordFilter] = useState<RecordFilter>('active');
  const [detailRx, setDetailRx] = useState<SavedPrescription | null>(null);
  const [apiRecords, setApiRecords] = useState<SavedPrescription[] | null>(null);
  const [apiLive, setApiLive] = useState(false);
  const [symptomSummary, setSymptomSummary] = useState('3 mentions of morning dizziness in the last 14 days');
  const [symptomEntries, setSymptomEntries] = useState<SymptomLogEntry[]>([]);
  const [doctorPackOpen, setDoctorPackOpen] = useState(false);
  const [genericSwaps, setGenericSwaps] = useState<GenericSaltAlternative[]>([]);
  const [briefCopied, setBriefCopied] = useState(false);

  const mapApiRecord = (r: MedicalRecord): SavedPrescription => ({
    id: r.id,
    memberId: r.memberId,
    category: r.category,
    title: r.title,
    doctor: r.doctor,
    specialty: r.specialty,
    date: r.date,
    version: r.version,
    status: r.status,
    fileName: r.files[0]?.name || 'Record.pdf',
    linkedMedCount: r.extractedMeds.length,
    files: r.files.map((f) => ({ id: f.id, name: f.name, pages: f.pages, type: f.type })),
    extractedMeds: r.extractedMeds.map((m) => ({
      name: m.name,
      dosage: m.dosage,
      timing: m.timing,
      condition: m.condition,
      store: m.store,
      change: m.change,
      previousDosage: m.previousDosage,
    })),
    supersedesId: r.supersedesId,
    supersededById: r.supersededById,
    overrideNote: r.overrideNote,
  });

  const refreshBackendRecords = () => {
    apiClient
      .listRecords()
      .then((res) => {
        if (Array.isArray(res.records)) {
          setApiRecords(res.records.map(mapApiRecord));
          setApiLive(true);
        }
      })
      .catch(() => {
        setApiLive(false);
      });
  };

  useEffect(() => {
    refreshBackendRecords();
    apiClient
      .listGenericSwaps()
      .then((res) => setGenericSwaps(res.alternatives || []))
      .catch(() => setGenericSwaps([]));
  }, []);

  const doctorPackMember = useMemo(() => {
    if (selectedMember === 'all') return null;
    return familyMembers.find((m) => m.id === selectedMember) || null;
  }, [selectedMember, familyMembers]);

  const doctorPackMeds = useMemo(() => {
    return doctorPackMember
      ? medicines.filter((m) => m.memberId === doctorPackMember.id)
      : medicines;
  }, [doctorPackMember, medicines]);

  const doctorPackAlerts = useMemo(() => {
    return getActiveDrugPantryAlerts({
      targetName: doctorPackMember ? doctorPackMember.callName : 'Everyone',
      familyMembers,
      medicines,
      rules,
      guardrails: [],
      genericAlts: genericSwaps,
    });
  }, [doctorPackMember, familyMembers, medicines, rules, genericSwaps]);

  const doctorPackGenericQuestions = useMemo(() => {
    return genericSwaps.filter((g) => {
      const first = g.brandedName.toLowerCase().split(/\s+/)[0];
      return first.length >= 3 && doctorPackMeds.some((m) => m.name.toLowerCase().includes(first));
    });
  }, [genericSwaps, doctorPackMeds]);

  const doctorPackRecentOrders = useMemo(() => {
    if (!doctorPackMember) return orderHistory.slice(0, 5);
    const memberMedIds = new Set(doctorPackMeds.map((m) => m.id));
    const memberMedKeywords = doctorPackMeds
      .map((m) => m.name.toLowerCase().split(/\s+/)[0])
      .filter((w) => w.length >= 4);
    return orderHistory
      .filter((ord) =>
        (ord.items || []).some((it) => {
          if (it.linkedHealthMedId && memberMedIds.has(it.linkedHealthMedId)) return true;
          const nm = (it.name || '').toLowerCase();
          return memberMedKeywords.some((kw) => nm.includes(kw));
        })
      )
      .slice(0, 5);
  }, [doctorPackMember, doctorPackMeds, orderHistory]);

  const buildDoctorBriefText = () => {
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const header = doctorPackMember
      ? `${doctorPackMember.fullName} (${doctorPackMember.callName}, ${doctorPackMember.relationTag}) · Age ${doctorPackMember.age} · Blood ${doctorPackMember.bloodGroup}`
      : `Family Summary (${familyMembers.map((m) => m.callName).join(', ') || 'Household'})`;
    const lines: string[] = [
      `DOCTOR-VISIT BRIEF (${today})`,
      `Prepared via ${APP_CONFIG.appName}`,
      '',
      `PATIENT: ${header}`,
    ];
    if (doctorPackMember) {
      if (doctorPackMember.conditions) lines.push(`Conditions: ${doctorPackMember.conditions}`);
      if (doctorPackMember.allergies) lines.push(`Allergies: ${doctorPackMember.allergies}`);
    } else {
      familyMembers.forEach((m) => {
        lines.push(`- ${m.callName}: ${m.conditions || 'No conditions logged'}${m.allergies ? ` | Allergies: ${m.allergies}` : ''}`);
      });
    }

    lines.push('', `ACTIVE MEDICINES (${doctorPackMeds.length}):`);
    if (doctorPackMeds.length === 0) {
      lines.push('- None on file');
    } else {
      doctorPackMeds.forEach((m) => {
        lines.push(`- ${m.name} (${m.dosage}) · ${m.timing}${m.sourceDoctor ? ` [${m.sourceDoctor}]` : ''} · Refill in ${m.refillInDays}d`);
      });
    }

    lines.push('', `RECENT SYMPTOMS (${symptomEntries.length}):`);
    lines.push(symptomSummary);
    symptomEntries.slice(0, 5).forEach((s) => {
      lines.push(`- [${s.displayTime}] ${s.memberCallName} · ${s.symptomTag}: "${s.originalMessage}"`);
    });

    if (doctorPackAlerts.length > 0) {
      lines.push('', `DRUG × PANTRY CHECKS TO CONFIRM (${doctorPackAlerts.length}):`);
      doctorPackAlerts.forEach((a) => {
        lines.push(`- ${a.itemLabel} × ${a.medName}: ${a.detail}`);
      });
    }

    if (doctorPackGenericQuestions.length > 0) {
      lines.push('', `SAME-SALT GENERIC QUESTIONS (CONFIRM WITH DOCTOR):`);
      doctorPackGenericQuestions.forEach((g) => {
        lines.push(`- Switch ${g.brandedName} (₹${g.brandedPriceInr}) → ${g.genericName} (${g.saltComposition}, ₹${g.genericPriceInr})?`);
      });
    }

    if (doctorPackRecentOrders.length > 0) {
      lines.push('', `RECENT ORDERS (${doctorPackRecentOrders.length}):`);
      doctorPackRecentOrders.forEach((o) => {
        lines.push(`- ${o.date}: ${o.title} · ₹${o.total}${o.stores.length ? ` (${o.stores.join(', ')})` : ''}`);
      });
    }

    return lines.join('\n');
  };

  const handleCopyDoctorBrief = async () => {
    await Clipboard.setStringAsync(buildDoctorBriefText()).catch(() => undefined);
    setBriefCopied(true);
    showToast('Doctor-Visit Brief copied', 'success');
    setTimeout(() => setBriefCopied(false), 2200);
  };

  const handleShareDoctorBrief = async () => {
    const text = buildDoctorBriefText();
    await Clipboard.setStringAsync(text).catch(() => undefined);
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => {
      showToast('Copied brief — paste in WhatsApp', 'info');
    });
  };

  useEffect(() => {
    let mounted = true;
    const FALLBACK_SYMPTOMS: SymptomLogEntry[] = [
      {
        id: 'sym_1',
        householdId: 'demo-household',
        memberId: 'fam_papa',
        memberCallName: 'Papa',
        symptomTag: 'Morning Dizziness',
        originalMessage: 'Beta, subah se thoda chakkar aa raha hai',
        source: 'whatsapp_voice',
        severity: 'moderate',
        loggedAt: '2026-12-26T08:15:00.000Z',
        displayTime: 'Yesterday, 8:15 AM',
      },
      {
        id: 'sym_2',
        householdId: 'demo-household',
        memberId: 'fam_papa',
        memberCallName: 'Papa',
        symptomTag: 'Morning Dizziness',
        originalMessage: 'Aaj phir uthte waqt halka chakkar laga',
        source: 'whatsapp_voice',
        severity: 'mild',
        loggedAt: '2026-12-21T07:50:00.000Z',
        displayTime: '21 Dec, 7:50 AM',
      },
      {
        id: 'sym_3',
        householdId: 'demo-household',
        memberId: 'fam_papa',
        memberCallName: 'Papa',
        symptomTag: 'Morning Dizziness',
        originalMessage: 'Subah BP goli ke baad thoda halka chakkar tha',
        source: 'whatsapp_text',
        severity: 'mild',
        loggedAt: '2026-12-15T09:10:00.000Z',
        displayTime: '15 Dec, 9:10 AM',
      },
    ];

    const buildSummary = (entries: SymptomLogEntry[], forMemberId: string) => {
      const m = familyMembers.find((f) => f.id === forMemberId);
      const who = m ? m.callName : 'family';
      if (entries.length === 0) {
        return forMemberId === 'all'
          ? 'No symptoms logged yet'
          : `No symptoms logged for ${who} yet`;
      }
      const tags = new Map<string, number>();
      entries.forEach((e) => tags.set(e.symptomTag, (tags.get(e.symptomTag) || 0) + 1));
      const top = Array.from(tags.entries()).sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] > 1) {
        return `${top[1]} mentions of ${top[0].toLowerCase()} (${forMemberId === 'all' ? 'across family' : who})`;
      }
      return `${entries.length} logged symptom${entries.length === 1 ? '' : 's'} for ${who}`;
    };

    apiClient
      .listSymptoms(selectedMember)
      .then((res) => {
        if (!mounted) return;
        const raw = res.entries || [];
        const scoped =
          selectedMember === 'all'
            ? raw
            : raw.filter((e) => e.memberId === selectedMember);
        setSymptomEntries(scoped);
        setSymptomSummary(
          scoped.length > 0 && res.summary && selectedMember === 'all'
            ? res.summary
            : buildSummary(scoped, selectedMember)
        );
      })
      .catch(() => {
        if (!mounted) return;
        const scoped =
          selectedMember === 'all'
            ? FALLBACK_SYMPTOMS
            : FALLBACK_SYMPTOMS.filter((e) => e.memberId === selectedMember);
        setSymptomEntries(scoped);
        setSymptomSummary(buildSummary(scoped, selectedMember));
      });
    return () => {
      mounted = false;
    };
  }, [selectedMember, familyMembers]);

  const effectiveRecords = apiLive && apiRecords !== null ? apiRecords : prescriptions;

  useEffect(() => {
    const openRxId = route.params?.openRxId;
    if (!openRxId) return;
    const match = effectiveRecords.find((r) => r.id === openRxId);
    if (match) {
      setSection('records');
      setDetailRx(match);
    }
  }, [route.params?.openRxId, effectiveRecords]);

  // Add Medicine Modal
  const [addMedOpen, setAddMedOpen] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('10 mg • 1 tab');
  const [medTiming, setMedTiming] = useState('After dinner');
  const [medCondition, setMedCondition] = useState('Wellness');
  const [medStore, setMedStore] = useState<'tata_1mg' | 'amazon_pharmacy'>('tata_1mg');

  // Calm 2-Step Add Medical Record Modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadStep, setUploadStep] = useState<1 | 2>(1);
  const [recCategory, setRecCategory] = useState<RecordCategory>('Prescription');
  const [recMemberId, setRecMemberId] = useState<string>(familyMembers[0]?.id || 'fam_papa');
  const [recFiles, setRecFiles] = useState<RxFileAttachment[]>([
    { id: 'init-f1', name: 'Record_Page_1.jpg', pages: 1, type: 'Photo' },
  ]);
  const [recTitle, setRecTitle] = useState('');
  const [recDoctor, setRecDoctor] = useState('');
  const [recSpecialty, setRecSpecialty] = useState<RxSpecialty>('Cardiology');
  const [recExtracted, setRecExtracted] = useState<RxExtractedMed[]>([]);
  const [recNote, setRecNote] = useState('');
  const [recMode, setRecMode] = useState<'override' | 'keep_both'>('override');
  const [recTargetId, setRecTargetId] = useState<string | null>(null);

  const memberName = (id: string) =>
    familyMembers.find((m) => m.id === id)?.callName || 'Family';

  const filteredRecords = useMemo(
    () =>
      selectedMember === 'all'
        ? effectiveRecords
        : effectiveRecords.filter((r) => r.memberId === selectedMember),
    [effectiveRecords, selectedMember]
  );

  const activeRecords = useMemo(
    () => filteredRecords.filter((r) => r.status === 'active'),
    [filteredRecords]
  );
  const historyRecords = useMemo(
    () => filteredRecords.filter((r) => r.status !== 'active'),
    [filteredRecords]
  );

  const filteredMeds = useMemo(
    () =>
      selectedMember === 'all'
        ? medicines
        : medicines.filter((m) => m.memberId === selectedMember),
    [medicines, selectedMember]
  );

  const doctorGroups = useMemo(() => {
    const map = new Map<
      string,
      { doctor: string; specialty: RxSpecialty; items: SavedPrescription[] }
    >();
    filteredRecords.forEach((rx) => {
      const key = rx.doctor.trim().toLowerCase();
      const prev = map.get(key);
      if (prev) prev.items.push(rx);
      else map.set(key, { doctor: rx.doctor, specialty: rx.specialty, items: [rx] });
    });
    return Array.from(map.values());
  }, [filteredRecords]);

  // Smart follow-up / cross-doctor detection scoped strictly to the SAME family member!
  const smartMatch = useMemo(() => {
    const memberActive = effectiveRecords.filter(
      (r) => r.status === 'active' && r.memberId === recMemberId
    );
    const docNorm = recDoctor.trim().toLowerCase();
    if (recTargetId) {
      const target = memberActive.find((r) => r.id === recTargetId);
      if (target) {
        const sameDoc =
          docNorm.length > 0 && target.doctor.toLowerCase().includes(docNorm);
        return { kind: sameDoc ? 'same_doctor' : 'cross_doctor', target } as const;
      }
    }
    if (docNorm.length >= 3) {
      const sameDoc = memberActive.find(
        (r) =>
          (r.doctor.toLowerCase().includes(docNorm) ||
            docNorm.includes(r.doctor.toLowerCase())) &&
          r.specialty === recSpecialty
      );
      if (sameDoc) return { kind: 'same_doctor', target: sameDoc } as const;
    }
    const sameSpec = memberActive.find((r) => r.specialty === recSpecialty);
    if (sameSpec && docNorm.length >= 2) {
      return { kind: 'cross_doctor', target: sameSpec } as const;
    }
    return null;
  }, [prescriptions, recMemberId, recDoctor, recSpecialty, recTargetId]);

  const openUploadFresh = () => {
    setUploadStep(1);
    setRecCategory('Prescription');
    setRecMemberId(
      selectedMember !== 'all' ? selectedMember : familyMembers[0]?.id || 'fam_papa'
    );
    setRecFiles([{ id: `f-${Date.now()}`, name: 'Record_Scan_1.jpg', pages: 1, type: 'Photo' }]);
    setRecTitle('');
    setRecDoctor('');
    setRecSpecialty('Cardiology');
    setRecExtracted([]);
    setRecNote('');
    setRecMode('override');
    setRecTargetId(null);
    setUploadOpen(true);
  };

  const openOverrideFor = (rx: SavedPrescription) => {
    setUploadStep(2);
    setRecCategory(rx.category);
    setRecMemberId(rx.memberId);
    setRecTitle(`${rx.specialty} Follow-up`);
    setRecDoctor(rx.doctor);
    setRecSpecialty(rx.specialty);
    setRecFiles([
      {
        id: `f-${Date.now()}`,
        name: `${rx.doctor.replace(/[^a-zA-Z]/g, '')}_Followup.pdf`,
        pages: 2,
        type: 'PDF',
      },
    ]);
    setRecExtracted(
      rx.extractedMeds.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              change: 'updated',
              previousDosage: `${m.dosage} (${m.timing})`,
              timing: 'Updated timing — review after meal',
            }
          : { ...m, change: 'kept' }
      )
    );
    setRecNote(`Follow-up replacing ${rx.title} (v${rx.version}).`);
    setRecMode('override');
    setRecTargetId(rx.id);
    setDetailRx(null);
    setUploadOpen(true);
  };

  const applyPreset = (p: RecordPreset) => {
    setRecCategory(p.category);
    setRecTitle(p.title);
    setRecDoctor(p.doctor);
    setRecSpecialty(p.specialty);
    setRecFiles(p.files.map((f, i) => ({ ...f, id: `${f.id}-${Date.now()}-${i}` })));
    setRecExtracted(p.extractedMeds);
    setRecNote(p.overrideNote);
    setRecTargetId(null);
    if (p.id === 'preset-cardio-followup' || p.id === 'preset-cross-doc') {
      setRecMemberId('fam_papa');
    }
    setRecMode(p.id === 'preset-cross-doc' ? 'keep_both' : 'override');
  };

  const addMockFile = (type: 'PDF' | 'Photo') => {
    const idx = recFiles.length + 1;
    setRecFiles((prev) => [
      ...prev,
      {
        id: `f-${Date.now()}-${idx}`,
        name: type === 'PDF' ? `Medical_Doc_${idx}.pdf` : `Record_Page_${idx}.jpg`,
        pages: type === 'PDF' ? 2 : 1,
        type,
      },
    ]);
  };

  const handleSaveRecord = () => {
    const isOverride = Boolean(smartMatch && recMode === 'override');
    const saved = addOrOverridePrescription({
      title: recTitle || `${recSpecialty} ${recCategory}`,
      doctor: recDoctor || 'Consulting Doctor',
      specialty: recSpecialty,
      category: recCategory,
      memberId: recMemberId,
      files: recFiles,
      extractedMeds: recExtracted,
      mode: smartMatch ? recMode : 'new',
      targetRxId: isOverride ? smartMatch?.target.id : undefined,
      overrideNote: recNote || undefined,
      syncMedsToActive: true,
    });
    apiClient
      .parseRecord({
        householdId: 'demo-household',
        memberId: recMemberId,
        category: recCategory,
        specialty: recSpecialty,
        title: recTitle || `${recSpecialty} ${recCategory}`,
        doctor: recDoctor || 'Consulting Doctor',
        fileName: recFiles[0]?.name,
      })
      .then(() => refreshBackendRecords())
      .catch(() => undefined);
    setUploadOpen(false);
    setSection('records');
    setRecordFilter('active');
    showToast(
      isOverride
        ? `Updated to v${saved.version} — previous kept in History`
        : `${recCategory} saved for ${memberName(recMemberId)}`,
      'success'
    );
  };

  const handleSaveMed = () => {
    const clean = medName.trim();
    if (!clean) return;
    addMedicine({
      memberId:
        selectedMember !== 'all' ? selectedMember : familyMembers[0]?.id || 'fam_papa',
      name: clean,
      shortLabel: clean,
      dosage: medDosage.trim() || 'As prescribed',
      timing: medTiming.trim() || 'Daily',
      condition: medCondition.trim() || 'Care',
      store: medStore,
      defaultUrl:
        medStore === 'tata_1mg'
          ? `https://www.1mg.com/search/all?name=${encodeURIComponent(clean)}`
          : `https://www.amazon.in/s?k=${encodeURIComponent(clean)}`,
      price: 120,
      mrp: 140,
      refillInDays: 14,
      packLabel: 'Strip of 15',
    });
    setMedName('');
    setAddMedOpen(false);
    showToast(`${clean} synced to Cart & Emergency ID`, 'success');
  };

  const findRxById = (id?: string) =>
    id ? prescriptions.find((r) => r.id === id) : undefined;

  const renderCleanRecordRow = (rx: SavedPrescription) => {
    const meta = CATEGORY_META[rx.category] || CATEGORY_META.Prescription;
    const isHistory = rx.status !== 'active';
    return (
      <Pressable
        key={rx.id}
        onPress={() => setDetailRx(rx)}
        style={({ pressed }) => [
          styles.recRow,
          isHistory && styles.recRowHistory,
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.recIcon, { backgroundColor: isHistory ? '#E2E8F0' : meta.bg }]}>
          <Ionicons
            name={isHistory ? 'time-outline' : meta.icon}
            size={18}
            color={isHistory ? COLORS.textSecondary : meta.color}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={[styles.recTitle, isHistory && { color: COLORS.textSecondary }]}
            numberOfLines={1}
          >
            {rx.title}
          </Text>
          <Text style={styles.recMeta} numberOfLines={1}>
            {memberName(rx.memberId)} • {rx.doctor} • {rx.date}
          </Text>
        </View>
        <View style={styles.recRight}>
          <Badge
            compact
            tone={
              rx.status === 'active'
                ? 'success'
                : rx.status === 'superseded'
                ? 'amber'
                : 'neutral'
            }
            label={
              rx.status === 'active'
                ? `v${rx.version}`
                : rx.status === 'superseded'
                ? 'Replaced'
                : 'Archived'
            }
          />
          <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
        </View>
      </Pressable>
    );
  };

  return (
    <ScreenContainer>
      <Header
        title="Health"
        subtitle="Medical records & medicines"
        whatsAppThread="medical"
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Member Switcher at TOP so everything below clearly scopes to the selected person */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.memberRow, { marginTop: 10, marginBottom: 10 }]}
        >
          {familyMembers.map((m) => {
            const active = selectedMember === m.id;
            const initial = (m.callName || '?').slice(0, 1).toUpperCase();
            return (
              <Pressable
                key={m.id}
                onPress={() => setSelectedMember(m.id)}
                style={[
                  styles.memberPill,
                  { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6 },
                  active && styles.memberPillActive,
                ]}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: active ? 'rgba(255,255,255,0.22)' : '#E2E8F0',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: active ? '#FFFFFF' : '#334155' }}>
                    {initial}
                  </Text>
                </View>
                <Text
                  style={[styles.memberPillText, active && { color: '#FFFFFF' }]}
                >
                  {m.callName}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setSelectedMember('all')}
            style={[
              styles.memberPill,
              selectedMember === 'all' && styles.memberPillActive,
            ]}
          >
            <Text
              style={[
                styles.memberPillText,
                selectedMember === 'all' && { color: '#FFFFFF' },
              ]}
            >
              All ({effectiveRecords.filter((r) => r.status === 'active').length})
            </Text>
          </Pressable>
          <Pressable onPress={openAddMemberSheet} style={styles.addMemberPill}>
            <Ionicons name="add" size={14} color={COLORS.primaryDark} />
            <Text style={styles.addMemberText}>Add</Text>
          </Pressable>
        </ScrollView>

        {/* 2. Selected Member Health Overview + 1-Tap Doctor-Visit Pack */}
        {doctorPackMember ? (
          <Card style={{ marginBottom: 12, padding: 14, gap: 10, borderWidth: 1, borderColor: '#CCFBF1', backgroundColor: '#FFFFFF' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: '#0F766E',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#FFFFFF' }}>
                  {(doctorPackMember.callName || '?').slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.textPrimary }}>
                  {doctorPackMember.fullName}
                  <Text style={{ fontWeight: '600', color: COLORS.textSecondary }}> · {doctorPackMember.callName}</Text>
                </Text>
                <Text style={{ fontSize: 11.5, color: COLORS.textSecondary, fontWeight: '600' }}>
                  {[
                    doctorPackMember.relationTag,
                    doctorPackMember.age,
                    doctorPackMember.bloodGroup ? `Blood ${doctorPackMember.bloodGroup}` : null,
                    doctorPackMember.preferredLanguage && doctorPackMember.preferredLanguage !== 'English'
                      ? `WhatsApp: ${doctorPackMember.preferredLanguage}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  backgroundColor: apiLive ? '#DCFCE7' : '#FEF3C7',
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color: apiLive ? '#047857' : '#B45309' }}>
                  {apiLive ? 'Synced live' : 'Local mode'}
                </Text>
              </View>
            </View>

            {/* Condition & Allergy Chips */}
            {(doctorPackMember.conditions || (doctorPackMember.allergies && !/^none/i.test(doctorPackMember.allergies.trim()))) ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(doctorPackMember.conditions || '')
                  .split(/[,;]+/)
                  .map((c) => c.trim())
                  .filter(Boolean)
                  .map((cond) => (
                    <View
                      key={cond}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: '#F1F5F9',
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#334155' }}>{cond}</Text>
                    </View>
                  ))}
                {doctorPackMember.allergies && !/^none/i.test(doctorPackMember.allergies.trim()) ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: '#FFF1F2',
                      borderWidth: 1,
                      borderColor: '#FECDD3',
                    }}
                  >
                    <Ionicons name="alert-circle" size={11} color="#BE123C" />
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#BE123C' }}>
                      Allergy: {doctorPackMember.allergies}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Scoped 1-Tap Doctor-Visit Pack CTA */}
            <Pressable
              onPress={() => setDoctorPackOpen(true)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 11,
                borderRadius: RADIUS.md,
                backgroundColor: pressed ? '#CCFBF1' : '#F0FDFA',
                borderWidth: 1,
                borderColor: '#99F6E4',
              })}
            >
              <Ionicons name="document-text" size={18} color="#0F766E" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F766E' }}>
                  {doctorPackMember.callName}&apos;s Doctor-Visit Pack
                </Text>
                <Text style={{ fontSize: 11, color: '#115E59', marginTop: 1 }}>
                  {doctorPackMeds.length} active Rx · {symptomEntries.length} symptom{symptomEntries.length === 1 ? '' : 's'} · {doctorPackAlerts.length} food/drug check{doctorPackAlerts.length === 1 ? '' : 's'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#0F766E' }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>Open</Text>
                <Ionicons name="chevron-forward" size={12} color="#FFFFFF" />
              </View>
            </Pressable>
          </Card>
        ) : (
          <Card style={{ marginBottom: 12, padding: 13, gap: 8, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F766E' }}>
                  Pick a family member for a Doctor-Visit Pack
                </Text>
                <Text style={{ fontSize: 11.5, color: '#115E59', marginTop: 1 }}>
                  So allergies, prescriptions, and symptoms never get mixed up.
                </Text>
              </View>
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  backgroundColor: apiLive ? '#DCFCE7' : '#FEF3C7',
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color: apiLive ? '#047857' : '#B45309' }}>
                  {apiLive ? 'Synced live' : 'Local mode'}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {familyMembers.map((m) => (
                <Pressable
                  key={`pick-${m.id}`}
                  onPress={() => setSelectedMember(m.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: '#0F766E',
                  }}
                >
                  <Ionicons name="document-text-outline" size={12} color="#0F766E" />
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F766E' }}>
                    {m.callName}&apos;s Pack
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        {/* 3. Member-Scoped Voice-Note Symptom Timeline */}
        <Card
          style={{
            marginBottom: 12,
            padding: 14,
            gap: 8,
            backgroundColor: symptomEntries.length > 0 ? '#FFF7ED' : '#F8FAFC',
            borderColor: symptomEntries.length > 0 ? '#FED7AA' : '#E2E8F0',
            borderWidth: 1,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: symptomEntries.length > 0 ? '#EA580C' : '#94A3B8',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="pulse" size={14} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '800',
                  color: symptomEntries.length > 0 ? '#9A3412' : '#475569',
                  letterSpacing: 0.4,
                }}
              >
                {doctorPackMember
                  ? `${doctorPackMember.callName.toUpperCase()}'S SYMPTOM TIMELINE`
                  : 'FAMILY SYMPTOM TIMELINE'}
              </Text>
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '700',
                  color: symptomEntries.length > 0 ? '#7C2D12' : '#64748B',
                  marginTop: 1,
                }}
              >
                {symptomSummary}
              </Text>
            </View>
          </View>
          {symptomEntries.length === 0 ? (
            <Text style={{ fontSize: 11.5, color: '#64748B', lineHeight: 16 }}>
              Send a WhatsApp voice note or message mentioning{' '}
              {doctorPackMember ? doctorPackMember.callName : 'a family member'} and it&apos;ll be logged here automatically.
            </Text>
          ) : (
            symptomEntries.slice(0, 3).map((entry) => (
              <View
                key={entry.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingTop: 7,
                  borderTopWidth: 1,
                  borderTopColor: '#FFEDD5',
                }}
              >
                <Ionicons
                  name={entry.source === 'whatsapp_text' ? 'chatbubble-ellipses' : 'mic'}
                  size={13}
                  color="#C2410C"
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#431407' }}>
                    {doctorPackMember ? entry.symptomTag : `${entry.memberCallName} · ${entry.symptomTag}`}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: '#7C2D12' }} numberOfLines={1}>
                    “{entry.originalMessage}”
                  </Text>
                </View>
                <Text style={{ fontSize: 10.5, fontWeight: '600', color: '#9A3412' }}>
                  {entry.displayTime}
                </Text>
              </View>
            ))
          )}
        </Card>

        {/* Clean 2-Mode Switcher */}
        <View style={styles.mainSeg}>
          <Pressable
            onPress={() => setSection('records')}
            style={[styles.mainSegBtn, section === 'records' && styles.mainSegActive]}
          >
            <Text
              style={[
                styles.mainSegText,
                section === 'records' && styles.mainSegTextActive,
              ]}
            >
              Medical Records
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSection('meds')}
            style={[styles.mainSegBtn, section === 'meds' && styles.mainSegActive]}
          >
            <Text
              style={[
                styles.mainSegText,
                section === 'meds' && styles.mainSegTextActive,
              ]}
            >
              Medicines ({filteredMeds.length})
            </Text>
          </Pressable>
        </View>

        {section === 'records' ? (
          <>
            <View style={styles.subBar}>
              <View style={styles.filterPills}>
                {(
                  [
                    { k: 'active', l: `Active (${activeRecords.length})` },
                    { k: 'history', l: `History (${historyRecords.length})` },
                    { k: 'doctor', l: `Doctors (${doctorGroups.length})` },
                  ] as const
                ).map((f) => (
                  <Pressable
                    key={f.k}
                    onPress={() => setRecordFilter(f.k)}
                    style={[
                      styles.subChip,
                      recordFilter === f.k && styles.subChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        recordFilter === f.k && { color: COLORS.primaryDark },
                      ]}
                    >
                      {f.l}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={openUploadFresh} style={styles.addRecBtn}>
                <Ionicons name="add" size={15} color="#FFFFFF" />
                <Text style={styles.addRecText}>Add</Text>
              </Pressable>
            </View>

            {recordFilter === 'active' ? (
              <View style={styles.listCard}>
                {activeRecords.map(renderCleanRecordRow)}
                {activeRecords.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>No active records yet.</Text>
                    <Button label="Add Medical Record" onPress={openUploadFresh} />
                  </View>
                ) : null}
              </View>
            ) : null}

            {recordFilter === 'history' ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.calmHint}>
                  Previous versions stay archived here safely — tap any record to
                  compare or restore.
                </Text>
                <View style={styles.listCard}>
                  {historyRecords.map(renderCleanRecordRow)}
                  {historyRecords.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <Text style={styles.emptyText}>No archived history yet.</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            {recordFilter === 'doctor' ? (
              <View style={{ gap: 8 }}>
                {doctorGroups.map((g) => {
                  const activeCount = g.items.filter((i) => i.status === 'active').length;
                  const latest = g.items.find((i) => i.status === 'active');
                  return (
                    <Card key={g.doctor} padding="sm" style={styles.docCard}>
                      <View style={styles.docRow}>
                        <View style={styles.docAvatar}>
                          <Ionicons name="medkit" size={15} color={COLORS.primaryDark} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.docName}>{g.doctor}</Text>
                          <Text style={styles.recMeta}>
                            {g.specialty} • {activeCount} active • {g.items.length - activeCount} past
                          </Text>
                        </View>
                        <Pressable
                          onPress={() =>
                            latest ? openOverrideFor(latest) : openUploadFresh()
                          }
                          style={styles.followupPill}
                        >
                          <Text style={styles.followupText}>+ Update</Text>
                        </Pressable>
                      </View>
                    </Card>
                  );
                })}
              </View>
            ) : null}
          </>
        ) : (
          <View style={{ gap: 10 }}>
            <View style={styles.medHeadRow}>
              <Text style={styles.sectionLabel}>ACTIVE &amp; REFILLS</Text>
              <Pressable onPress={() => setAddMedOpen(true)}>
                <Text style={styles.addLink}>+ Add Medicine</Text>
              </Pressable>
            </View>
            <View style={styles.listCard}>
              {filteredMeds.map((med) => {
                const urgent = med.refillInDays <= 7;
                return (
                  <View key={med.id} style={styles.medRow}>
                    <View
                      style={[
                        styles.refillDot,
                        { backgroundColor: urgent ? '#E11D48' : '#10B981' },
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recTitle}>{med.name}</Text>
                      <Text style={styles.recMeta}>
                        {memberName(med.memberId)} • {med.dosage} • Due {med.refillInDays}d
                      </Text>
                      {med.sourceDoctor ? (
                        <Text style={styles.docTag}>{med.sourceDoctor}</Text>
                      ) : null}
                    </View>
                    <Pressable
                      onPress={() => {
                        addMedToCart(med.id);
                        showToast(`Added ${med.shortLabel} to Cart`, 'success');
                        navigation.navigate('CartTab');
                      }}
                      style={[styles.cartPill, urgent && styles.urgentPill]}
                    >
                      <Text
                        style={[
                          styles.cartPillText,
                          urgent && { color: '#BE123C' },
                        ]}
                      >
                        {urgent ? 'Refill' : 'Cart'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* CALM 2-STEP ADD MEDICAL RECORD SHEET */}
      <Modal
        visible={uploadOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setUploadOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setUploadOpen(false)} />
          <View style={[styles.sheet, { maxHeight: '88%' }]}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>
                  {uploadStep === 1 ? 'Add Medical Record' : 'Review & Smart Check'}
                </Text>
                <Text style={styles.sheetSub}>
                  Step {uploadStep} of 2 •{' '}
                  {uploadStep === 1
                    ? 'Pick category, family member & attach files'
                    : 'Auto-checks follow-ups & doctor overlaps'}
                </Text>
              </View>
              <Pressable onPress={() => setUploadOpen(false)} hitSlop={10}>
                <Ionicons name="close-circle" size={25} color={COLORS.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingBottom: 10 }}
            >
              {uploadStep === 1 ? (
                <>
                  <Text style={styles.miniLbl}>WHO IS THIS FOR?</Text>
                  <View style={styles.chipWrap}>
                    {familyMembers.map((m) => {
                      const active = recMemberId === m.id;
                      return (
                        <Pressable
                          key={m.id}
                          onPress={() => setRecMemberId(m.id)}
                          style={[styles.selChip, active && styles.selChipActive]}
                        >
                          <Text
                            style={[
                              styles.selChipText,
                              active && { color: '#FFFFFF' },
                            ]}
                          >
                            {m.callName} ({m.relationTag})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.miniLbl}>RECORD CATEGORY</Text>
                  <View style={styles.catGrid}>
                    {RECORD_CATEGORIES.map((cat) => {
                      const active = recCategory === cat.key;
                      return (
                        <Pressable
                          key={cat.key}
                          onPress={() => setRecCategory(cat.key)}
                          style={[
                            styles.catTile,
                            active && {
                              borderColor: cat.color,
                              backgroundColor: cat.bg,
                            },
                          ]}
                        >
                          <Ionicons name={cat.icon} size={19} color={cat.color} />
                          <Text style={styles.catName}>{cat.key}</Text>
                          <Text style={styles.catSub}>{cat.sub}</Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.filesBox}>
                    <View style={styles.filesHead}>
                      <Text style={styles.miniLbl}>
                        FILES ({recFiles.length})
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Pressable
                          onPress={() => addMockFile('Photo')}
                          style={styles.fileAddBtn}
                        >
                          <Text style={styles.fileAddText}>+ Photo</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => addMockFile('PDF')}
                          style={styles.fileAddBtn}
                        >
                          <Text style={styles.fileAddText}>+ PDF</Text>
                        </Pressable>
                      </View>
                    </View>
                    {recFiles.map((f) => (
                      <View key={f.id} style={styles.fileItem}>
                        <Ionicons
                          name={f.type === 'PDF' ? 'document-text' : 'image'}
                          size={14}
                          color={COLORS.primary}
                        />
                        <Text style={styles.fileName} numberOfLines={1}>
                          {f.name}
                        </Text>
                        <Text style={styles.filePages}>{f.pages}p</Text>
                        {recFiles.length > 1 ? (
                          <Pressable
                            onPress={() =>
                              setRecFiles((prev) => prev.filter((x) => x.id !== f.id))
                            }
                          >
                            <Ionicons name="close" size={14} color={COLORS.textMuted} />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.miniLbl}>DEMO SCENARIO SHORTCUTS</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {UPLOAD_PRESETS.map((p) => (
                      <Pressable
                        key={p.id}
                        onPress={() => applyPreset(p)}
                        style={styles.presetPill}
                      >
                        <Text style={styles.presetText}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <TextInput
                    value={recTitle}
                    onChangeText={setRecTitle}
                    placeholder={`${recCategory} title`}
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />
                  <TextInput
                    value={recDoctor}
                    onChangeText={(txt) => {
                      setRecDoctor(txt);
                      setRecTargetId(null);
                    }}
                    placeholder="Doctor / Hospital / Lab name"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />

                  <Text style={styles.miniLbl}>SPECIALTY</Text>
                  <View style={styles.chipWrap}>
                    {SPECIALTIES.map((sp) => (
                      <Pressable
                        key={sp}
                        onPress={() => {
                          setRecSpecialty(sp);
                          setRecTargetId(null);
                        }}
                        style={[
                          styles.selChip,
                          recSpecialty === sp && styles.selChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.selChipText,
                            recSpecialty === sp && { color: '#FFFFFF' },
                          ]}
                        >
                          {sp}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {smartMatch ? (
                    <View
                      style={[
                        styles.alertCard,
                        smartMatch.kind === 'cross_doctor' && styles.alertCardAmber,
                      ]}
                    >
                      <Text
                        style={[
                          styles.alertTitle,
                          smartMatch.kind === 'cross_doctor' && { color: COLORS.amber },
                        ]}
                      >
                        {smartMatch.kind === 'same_doctor'
                          ? `Follow-up to ${smartMatch.target.title} (v${smartMatch.target.version})`
                          : `Another doctor already manages ${memberName(recMemberId)}'s ${recSpecialty}`}
                      </Text>
                      <Text style={styles.alertDesc}>
                        Overriding archives v{smartMatch.target.version} safely in
                        History.
                      </Text>
                      <View style={styles.modeRow}>
                        <Pressable
                          onPress={() => setRecMode('override')}
                          style={[
                            styles.modeBtn,
                            recMode === 'override' && styles.modeBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.modeText,
                              recMode === 'override' && { color: '#FFFFFF' },
                            ]}
                          >
                            Override Previous
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setRecMode('keep_both')}
                          style={[
                            styles.modeBtn,
                            recMode === 'keep_both' && styles.modeBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.modeText,
                              recMode === 'keep_both' && { color: '#FFFFFF' },
                            ]}
                          >
                            Keep Both Active
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  {recExtracted.length > 0 ? (
                    <View style={styles.filesBox}>
                      <Text style={styles.miniLbl}>
                        EXTRACTED MEDICINES ({recExtracted.length})
                      </Text>
                      {recExtracted.map((m, idx) => (
                        <View key={`${m.name}-${idx}`} style={styles.diffRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.diffName}>{m.name}</Text>
                            <Text style={styles.recMeta}>
                              {m.dosage} • {m.timing}
                            </Text>
                          </View>
                          <Badge
                            compact
                            tone={CHANGE_BADGE[m.change || 'new'].tone}
                            label={CHANGE_BADGE[m.change || 'new'].label}
                          />
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {uploadStep === 2 ? (
                <Pressable
                  onPress={() => setUploadStep(1)}
                  style={styles.backSheetBtn}
                >
                  <Text style={styles.backSheetText}>Back</Text>
                </Pressable>
              ) : null}
              <View style={{ flex: 1 }}>
                {uploadStep === 1 ? (
                  <Button
                    label="Continue →"
                    onPress={() => setUploadStep(2)}
                    fullWidth
                  />
                ) : (
                  <Button
                    label={
                      smartMatch && recMode === 'override'
                        ? `Override v${smartMatch.target.version} & Save v${smartMatch.target.version + 1}`
                        : `Save ${recCategory}`
                    }
                    onPress={handleSaveRecord}
                    fullWidth
                  />
                )}
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* RECORD DETAILS & VERSION HISTORY MODAL */}
      <Modal
        visible={Boolean(detailRx)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailRx(null)}
      >
        <View style={styles.backdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setDetailRx(null)} />
          {detailRx ? (
            <View style={[styles.sheet, { maxHeight: '85%' }]}>
              <View style={styles.handle} />
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetTitle}>{detailRx.title}</Text>
                  <Text style={styles.sheetSub}>
                    {memberName(detailRx.memberId)} • {detailRx.category} • v{detailRx.version} • {detailRx.date}
                  </Text>
                </View>
                <Pressable onPress={() => setDetailRx(null)} hitSlop={10}>
                  <Ionicons name="close-circle" size={25} color={COLORS.textMuted} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingBottom: 10 }}
              >
                <Text style={styles.detailDoctor}>
                  {detailRx.doctor} • {detailRx.specialty}
                </Text>
                {detailRx.overrideNote ? (
                  <Card padding="sm" style={{ backgroundColor: COLORS.surfaceMuted }}>
                    <Text style={styles.calmHint}>{detailRx.overrideNote}</Text>
                  </Card>
                ) : null}

                {detailRx.supersedesId ? (
                  <Pressable
                    onPress={() => {
                      const prev = findRxById(detailRx.supersedesId);
                      if (prev) setDetailRx(prev);
                    }}
                    style={styles.lineageBtn}
                  >
                    <Ionicons name="arrow-back-circle" size={16} color={COLORS.primaryDark} />
                    <Text style={styles.lineageBtnText}>View previous version in History</Text>
                  </Pressable>
                ) : null}

                {detailRx.supersededById ? (
                  <Pressable
                    onPress={() => {
                      const next = findRxById(detailRx.supersededById);
                      if (next) setDetailRx(next);
                    }}
                    style={[styles.lineageBtn, { backgroundColor: COLORS.amberLight }]}
                  >
                    <Ionicons name="arrow-forward-circle" size={16} color={COLORS.amber} />
                    <Text style={[styles.lineageBtnText, { color: COLORS.amber }]}>
                      View newer version that replaced this
                    </Text>
                  </Pressable>
                ) : null}

                <View style={styles.filesBox}>
                  <Text style={styles.miniLbl}>FILES ({detailRx.files.length})</Text>
                  {detailRx.files.map((f) => (
                    <View key={f.id} style={styles.fileItem}>
                      <Ionicons
                        name={f.type === 'PDF' ? 'document-text' : 'image'}
                        size={14}
                        color={COLORS.primary}
                      />
                      <Text style={styles.fileName}>{f.name}</Text>
                      <Text style={styles.filePages}>{f.pages}p</Text>
                    </View>
                  ))}
                </View>

                {detailRx.extractedMeds.length > 0 ? (
                  <View style={styles.filesBox}>
                    <Text style={styles.miniLbl}>LINKED MEDICINES</Text>
                    {detailRx.extractedMeds.map((m, idx) => (
                      <View key={`${m.name}-${idx}`} style={styles.diffRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.diffName}>{m.name}</Text>
                          <Text style={styles.recMeta}>
                            {m.dosage} • {m.timing}
                          </Text>
                          {m.previousDosage ? (
                            <Text style={styles.prevDose}>Was: {m.previousDosage}</Text>
                          ) : null}
                        </View>
                        <Badge
                          compact
                          tone={CHANGE_BADGE[m.change || 'kept'].tone}
                          label={CHANGE_BADGE[m.change || 'kept'].label}
                        />
                      </View>
                    ))}
                  </View>
                ) : null}
              </ScrollView>

              {detailRx.status === 'active' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() => {
                      archivePrescription(detailRx.id);
                      apiClient
                        .updateRecord(detailRx.id, { status: 'archived' })
                        .then(() => refreshBackendRecords())
                        .catch(() => undefined);
                      setDetailRx(null);
                      showToast('Moved to History', 'info');
                    }}
                    style={styles.backSheetBtn}
                  >
                    <Text style={styles.backSheetText}>Archive</Text>
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Upload Follow-up Update"
                      onPress={() => openOverrideFor(detailRx)}
                      fullWidth
                    />
                  </View>
                </View>
              ) : (
                <Button
                  label="Restore to Active"
                  onPress={() => {
                    restorePrescription(detailRx.id);
                    apiClient
                      .updateRecord(detailRx.id, { status: 'active' })
                      .then(() => refreshBackendRecords())
                      .catch(() => undefined);
                    setDetailRx(null);
                    setRecordFilter('active');
                    showToast('Restored to Active', 'success');
                  }}
                  fullWidth
                />
              )}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Add Medicine Modal */}
      <Modal
        visible={addMedOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAddMedOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setAddMedOpen(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Add Medicine</Text>
            <TextInput
              value={medName}
              onChangeText={setMedName}
              placeholder="Medicine name"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={medDosage}
              onChangeText={setMedDosage}
              placeholder="Dosage"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={medTiming}
              onChangeText={setMedTiming}
              placeholder="Timing"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(
                [
                  { k: 'tata_1mg', l: 'Tata 1mg' },
                  { k: 'amazon_pharmacy', l: 'Amazon · Pharmacy' },
                ] as const
              ).map((o) => (
                <Pressable
                  key={o.k}
                  onPress={() => setMedStore(o.k)}
                  style={[styles.modeBtn, medStore === o.k && styles.modeBtnActive]}
                >
                  <Text
                    style={[
                      styles.modeText,
                      medStore === o.k && { color: '#FFFFFF' },
                    ]}
                  >
                    {o.l}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Button label="Save & Sync" onPress={handleSaveMed} fullWidth />
          </View>
        </View>
      </Modal>

      {/* Doctor-Visit Pack Modal (100% real data, ready to share or show doctor) */}
      <Modal
        visible={doctorPackOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDoctorPackOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setDoctorPackOpen(false)} />
          <View style={[styles.sheet, { maxHeight: '90%', paddingBottom: 18 }]}>
            <View style={styles.handle} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.4 }}>
                  DOCTOR-VISIT PACK
                </Text>
                <Text style={{ fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, marginTop: 1 }}>
                  {doctorPackMember ? `${doctorPackMember.fullName} (${doctorPackMember.callName})` : 'Household Health Brief'}
                </Text>
              </View>
              <Pressable onPress={() => setDoctorPackOpen(false)} style={{ padding: 6 }}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 12 }}>
              {/* Profile & Allergies */}
              <View style={{ backgroundColor: '#F8FAFC', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', gap: 4 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#475569', letterSpacing: 0.4 }}>PROFILE &amp; ALLERGIES</Text>
                {doctorPackMember ? (
                  <>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.textPrimary }}>
                      {doctorPackMember.relationTag} · Age {doctorPackMember.age} · Blood {doctorPackMember.bloodGroup}
                    </Text>
                    <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                      Conditions: {doctorPackMember.conditions || 'None logged'}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: doctorPackMember.allergies && !/^none/i.test(doctorPackMember.allergies) ? '#BE123C' : COLORS.textSecondary }}>
                      Allergies: {doctorPackMember.allergies || 'None logged'}
                    </Text>
                  </>
                ) : (
                  familyMembers.map((m) => (
                    <Text key={m.id} style={{ fontSize: 12, color: COLORS.textPrimary }}>
                      <Text style={{ fontWeight: '800' }}>{m.callName}</Text> ({m.age}, {m.bloodGroup}): {m.conditions || 'No conditions'}
                      {m.allergies ? ` · Allergies: ${m.allergies}` : ''}
                    </Text>
                  ))
                )}
              </View>

              {/* Active Medicines */}
              <View style={{ backgroundColor: '#F0FDFA', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#CCFBF1', gap: 6 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.4 }}>
                  ACTIVE PRESCRIPTIONS ({doctorPackMeds.length})
                </Text>
                {doctorPackMeds.length === 0 ? (
                  <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>No active medicines logged.</Text>
                ) : (
                  doctorPackMeds.map((m) => (
                    <View key={m.id} style={{ paddingTop: 4, borderTopWidth: 1, borderTopColor: '#CCFBF1' }}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.textPrimary }}>
                        {m.name} <Text style={{ fontWeight: '600', color: COLORS.textSecondary }}>· {m.dosage}</Text>
                      </Text>
                      <Text style={{ fontSize: 11.5, color: '#0F766E' }}>
                        {m.timing}{m.sourceDoctor ? ` · ${m.sourceDoctor}` : ''} · Refill in {m.refillInDays}d
                      </Text>
                    </View>
                  ))
                )}
              </View>

              {/* Symptom Timeline */}
              <View style={{ backgroundColor: '#FFF7ED', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#FED7AA', gap: 6 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#9A3412', letterSpacing: 0.4 }}>
                  SYMPTOM TIMELINE ({symptomEntries.length})
                </Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#7C2D12' }}>{symptomSummary}</Text>
                {symptomEntries.slice(0, 5).map((entry) => (
                  <View key={entry.id} style={{ paddingTop: 4, borderTopWidth: 1, borderTopColor: '#FFEDD5' }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#431407' }}>
                      {entry.memberCallName} · {entry.symptomTag} <Text style={{ fontWeight: '600', color: '#9A3412' }}>({entry.displayTime})</Text>
                    </Text>
                    <Text style={{ fontSize: 11.5, color: '#7C2D12' }}>“{entry.originalMessage}”</Text>
                  </View>
                ))}
              </View>

              {/* Drug x Pantry Checks */}
              {doctorPackAlerts.length > 0 ? (
                <View style={{ backgroundColor: '#FFFBEB', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#FDE68A', gap: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#B45309', letterSpacing: 0.4 }}>
                    DRUG × PANTRY CHECKS TO DISCUSS ({doctorPackAlerts.length})
                  </Text>
                  {doctorPackAlerts.map((a) => (
                    <View key={a.id} style={{ paddingTop: 4, borderTopWidth: 1, borderTopColor: '#FEF3C7', gap: 2 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
                        {a.itemLabel} × {a.medName}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: '#78350F', lineHeight: 16 }}>{a.detail}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Exact-salt generic questions */}
              {doctorPackGenericQuestions.length > 0 ? (
                <View style={{ backgroundColor: '#ECFDF5', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#A7F3D0', gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#047857', letterSpacing: 0.4, flex: 1 }}>
                      SAME-SALT QUESTIONS (NEVER AUTO-SWAPPED)
                    </Text>
                    <Pressable
                      onPress={async () => {
                        const draft = buildBatchedGenericWhatsAppDraft(
                          APP_CONFIG.appName,
                          doctorPackMember ? doctorPackMember.callName : 'our family',
                          doctorPackGenericQuestions.map((g) => ({ medicineName: g.brandedName, alt: g }))
                        );
                        await Clipboard.setStringAsync(draft).catch(() => undefined);
                        Linking.openURL(`https://wa.me/?text=${encodeURIComponent(draft)}`).catch(() => {
                          showToast('Copied generic questions — paste in WhatsApp', 'info');
                        });
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: '#0F766E' }}
                    >
                      <Ionicons name="logo-whatsapp" size={12} color="#FFFFFF" />
                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#FFFFFF' }}>
                        Ask All ({doctorPackGenericQuestions.length})
                      </Text>
                    </Pressable>
                  </View>
                  {doctorPackGenericQuestions.map((g) => (
                    <View key={g.id} style={{ paddingTop: 4, borderTopWidth: 1, borderTopColor: '#D1FAE5' }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#065F46' }}>
                        {g.brandedName} (₹{g.brandedPriceInr}) → {g.genericName} (₹{g.genericPriceInr})?
                      </Text>
                      <Text style={{ fontSize: 11.5, color: '#047857' }}>
                        Exact salt: {g.saltComposition} · {g.genericManufacturer}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Recent Placed Orders */}
              {doctorPackRecentOrders.length > 0 ? (
                <View style={{ backgroundColor: '#F8FAFC', borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', gap: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#475569', letterSpacing: 0.4 }}>
                    RECENT ORDERS ({doctorPackRecentOrders.length})
                  </Text>
                  {doctorPackRecentOrders.map((ord) => (
                    <View key={ord.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.textPrimary }}>{ord.title}</Text>
                        <Text style={{ fontSize: 11, color: COLORS.textSecondary }}>{ord.date} · {ord.stores.join(' · ')}</Text>
                      </View>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.textPrimary }}>₹{ord.total}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <Text style={{ fontSize: 11, color: '#64748B', fontStyle: 'italic', lineHeight: 15 }}>
                All cautions are prompts to confirm with your doctor — never a diagnosis or automatic prescription change.
              </Text>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
              <Pressable
                onPress={() => { void handleCopyDoctorBrief(); }}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: RADIUS.md, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' }}
              >
                <Ionicons name={briefCopied ? 'checkmark-circle' : 'copy-outline'} size={16} color={briefCopied ? '#059669' : COLORS.textPrimary} />
                <Text style={{ fontSize: 13, fontWeight: '800', color: briefCopied ? '#059669' : COLORS.textPrimary }}>
                  {briefCopied ? 'Copied!' : 'Copy Brief'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => { void handleShareDoctorBrief(); }}
                style={{ flex: 1.4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: RADIUS.md, backgroundColor: '#16A34A' }}
              >
                <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>Share on WhatsApp</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 2,
    paddingBottom: 112,
    gap: 12,
  },
  memberRow: {
    gap: 7,
    paddingVertical: 2,
  },
  memberPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  memberPillActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: COLORS.obsidian,
  },
  memberPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  addMemberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primaryMuted,
    backgroundColor: COLORS.primaryLight,
  },
  addMemberText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  mainSeg: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.lg,
    padding: 4,
    gap: 4,
  },
  mainSegBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  mainSegActive: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mainSegText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  mainSegTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
  subBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterPills: {
    flexDirection: 'row',
    gap: 5,
    flexShrink: 1,
  },
  subChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  subChipActive: {
    backgroundColor: COLORS.primaryLight,
  },
  subChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  addRecBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.primaryDark,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  addRecText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  recRowHistory: {
    backgroundColor: '#F8FAFC',
  },
  recIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  recMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  recRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  emptyBox: {
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  calmHint: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  docCard: {
    borderRadius: 16,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  docAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  followupPill: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  followupText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  medHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
  },
  addLink: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  medRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  refillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  docTag: {
    fontSize: 10.2,
    fontWeight: '700',
    color: COLORS.primaryDark,
    marginTop: 1,
  },
  cartPill: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  urgentPill: {
    backgroundColor: '#FFE4E6',
  },
  cartPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: SPACING.lg,
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  sheetSub: {
    fontSize: 11.2,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  miniLbl: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  selChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  selChipActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: COLORS.obsidian,
  },
  selChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catTile: {
    width: '48.5%',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    padding: 11,
    gap: 3,
  },
  catName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  catSub: {
    fontSize: 10.2,
    color: COLORS.textSecondary,
  },
  filesBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 10,
    gap: 7,
  },
  filesHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fileAddBtn: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  fileAddText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  fileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  fileName: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  filePages: {
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  presetPill: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  presetText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  alertCard: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    gap: 6,
  },
  alertCardAmber: {
    backgroundColor: COLORS.amberLight,
    borderColor: COLORS.amberBorder,
  },
  alertTitle: {
    fontSize: 12.2,
    fontWeight: '800',
    color: '#065F46',
  },
  alertDesc: {
    fontSize: 11.2,
    color: COLORS.textPrimary,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 7,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: COLORS.obsidian,
  },
  modeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  diffName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  prevDose: {
    fontSize: 10.2,
    color: COLORS.amber,
    fontStyle: 'italic',
  },
  detailDoctor: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  lineageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  lineageBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  backSheetBtn: {
    paddingHorizontal: 16,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSheetText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
});
