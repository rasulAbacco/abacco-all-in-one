import { healthDb } from '../../shared/db/healthClient.js';

/**
 * Fee schedules per clinic type (codes are internal; CDT/CPT codes are licensed and must be loaded by the
 * customer if they want them). Written to the Health DB. If the Main DB registration later rolls back,
 * these rows are orphaned reference data only (no PHI) and are invisible to any other tenant through RLS.
 */
const FEES = {
  DENTAL_CLINIC: [['D-EXAM', 'Comprehensive oral exam', 'Diagnostic', 9500, 30], ['D-XRAY', 'Bitewing X-rays (4)', 'Diagnostic', 7500, 15], ['D-CLEAN', 'Adult cleaning (prophylaxis)', 'Preventive', 12000, 45], ['D-FILL1', 'Composite filling, one surface', 'Restorative', 18500, 45], ['D-RCT', 'Root canal, molar', 'Endodontics', 115000, 90], ['D-CROWN', 'Porcelain crown', 'Prosthodontics', 125000, 90], ['D-EXT', 'Simple extraction', 'Oral surgery', 22000, 30]],
  SKIN_CLINIC: [['S-CONSULT', 'Skin consultation', 'Consult', 15000, 30], ['S-BOTOX', 'Neuromodulator (per area)', 'Injectables', 35000, 30], ['S-FILLER', 'Dermal filler (per syringe)', 'Injectables', 65000, 45], ['S-PEEL', 'Chemical peel', 'Treatments', 20000, 45], ['S-LASER', 'Laser resurfacing session', 'Treatments', 45000, 60], ['S-BIOPSY', 'Skin biopsy', 'Procedures', 25000, 30]],
  GENERAL_CLINIC: [['G-NEW', 'New patient visit', 'Visits', 18000, 40], ['G-EST', 'Established patient visit', 'Visits', 12000, 20], ['G-PHYS', 'Annual physical', 'Preventive', 22000, 45], ['G-FLU', 'Flu vaccine', 'Immunizations', 4500, 10], ['G-LAB', 'Basic metabolic panel', 'Lab', 6500, 10], ['G-ECG', 'ECG', 'Diagnostics', 9000, 20]],
  HOSPITAL: [['H-ER', 'Emergency visit', 'Emergency', 85000, 60], ['H-BED', 'Inpatient bed day (ward)', 'Inpatient', 220000, 1440], ['H-ICU', 'ICU bed day', 'Inpatient', 650000, 1440], ['H-XRAY', 'Chest X-ray', 'Radiology', 25000, 20], ['H-CT', 'CT scan', 'Radiology', 120000, 45], ['H-CBC', 'Complete blood count', 'Lab', 4500, 10]],
};
const BEDS = [['General ward', 'GW-01'], ['General ward', 'GW-02'], ['General ward', 'GW-03'], ['General ward', 'GW-04'], ['ICU', 'ICU-01'], ['ICU', 'ICU-02']];

export async function provisionHealth(_tx, { accountId, business, type, userId }) {
  const s = { accountId, businessId: business.id };
  await healthDb.$transaction(async (h) => {
    await h.$executeRaw`SELECT set_config('app.business_id', ${business.id}, true)`;
    await h.healthService.createMany({ data: (FEES[type.key] || []).map(([code, name, category, feeCents, durationMin]) => ({ ...s, code, name, category, feeCents, durationMin })) });
    if (type.key === 'HOSPITAL') await h.bed.createMany({ data: BEDS.map(([ward, code]) => ({ ...s, ward, code })) });
    if (userId) await h.provider.create({ data: { ...s, userId, name: 'Owner (edit provider details)', specialty: type.name } });
  });
}
