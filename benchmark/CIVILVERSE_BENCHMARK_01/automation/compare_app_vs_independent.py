"""Compare the application's Member/Slab Schedule CSV exports with the INDEPENDENT EXTRACTION (schedules/quantities.csv, slabs.csv).
Writes logs/app-vs-independent.json. Tolerances: length 0.5 mm-equivalent of the 3-decimal m display (0.0005 m),
volume 0.0005 m3 (display rounding), steel mass 0.05 kg (display rounding)."""
import csv, json, os
B = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda f: list(csv.DictReader([l for l in open(os.path.join(B, f), encoding='utf-8-sig') if not l.startswith('#')]))
app = {r['ID']: r for r in rd('schedules/app-member-schedule.csv')}
ind = {r['id']: r for r in rd('schedules/quantities.csv')}
bad = []
for k, r in ind.items():
    a = app.get(k)
    if not a: bad.append((k, 'missing in app')); continue
    dl = abs(float(a['Analytical length (m)']) - float(r['analytical_length_mm']) / 1000)
    dv = abs(float(a['Volume (m³)'] or 0) - float(r['gross_volume_m3'] or 0))
    dm = abs(float(a['Steel mass (kg)'] or 0) - float(r['mass_kg'] or 0)) if r['material_kind'] == 'steel' else 0
    if dl > 5e-4 or dv > 5e-4 or dm > 0.051: bad.append((k, dl, dv, dm))
sapp = {r['ID']: r for r in rd('schedules/app-slab-schedule.csv')}
sind = {r['id']: r for r in rd('schedules/slabs.csv')}
sbad = [(k, sapp[k]['Net area (m²)'], r['net_area_m2'], sapp[k]['Cast concrete (m³)'], r['net_volume_m3']) for k, r in sind.items()
        if abs(float(sapp[k]['Net area (m²)']) - float(r['net_area_m2'])) > 5e-4 or abs(float(sapp[k]['Cast concrete (m³)']) - float(r['net_volume_m3'])) > 5e-4]
tot = lambda rows, f: round(sum(float(x[f] or 0) for x in rows), 4)
out = {'members_compared': len(ind), 'member_mismatches': bad, 'slabs_compared': len(sind), 'slab_mismatches': sbad,
       'totals': {'app_member_volume_m3': tot(app.values(), 'Volume (m³)'), 'independent_member_volume_m3': tot(ind.values(), 'gross_volume_m3'),
                  'app_steel_mass_kg': tot(app.values(), 'Steel mass (kg)'), 'independent_steel_mass_kg': tot([x for x in ind.values() if x['material_kind'] == 'steel'], 'mass_kg'),
                  'app_slab_concrete_m3': tot(sapp.values(), 'Cast concrete (m³)'), 'independent_slab_volume_m3': tot(sind.values(), 'net_volume_m3')}}
json.dump(out, open(os.path.join(B, 'logs/app-vs-independent.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(json.dumps(out, ensure_ascii=False))
