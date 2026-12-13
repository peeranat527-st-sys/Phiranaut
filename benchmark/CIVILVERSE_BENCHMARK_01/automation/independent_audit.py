"""INDEPENDENT EXTRACTION — not produced by CIVILVERSE PRO.

Reads a saved .cvp.json (schema v8) and audits geometry, integrity and connectivity with code that does
not import anything from the application. Writes schedules/*.csv and logs/independent-audit.json.

Usage:  python automation/independent_audit.py model/CVP-BM-001.cvp.json
Units in the file: mm (length), MPa (stress), kg/m^3 (density). Nothing here is an analysis result.
"""
import csv, json, math, os, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
BUNDLE = os.path.dirname(HERE)
SRC = os.path.join(BUNDLE, sys.argv[1] if len(sys.argv) > 1 else 'model/CVP-BM-001.cvp.json')
p = json.load(open(SRC, encoding='utf-8'))
TOL = p['settings']['mergeTolerance']          # mm
SUSPECT = max(25.0, 10 * TOL)                   # proposal D-21 (not approved) — used only to list suspects
nodes = {n['id']: n for n in p['nodes']}
secs = {s['id']: s for s in p['sections']}
mats = {m['id']: m for m in p['materials']}
stories = {s['id']: s for s in p['stories']}
members = p['members']
role = lambda m: (m.get('metadata') or {}).get('framingRole') or ('column' if m['type'] == 'column' else 'beam')
P = lambda nid: (nodes[nid]['x'], nodes[nid]['y'], nodes[nid]['z'])
def dist(a, b): return math.dist(a, b)

# ---------------------------------------------------------------- section area (independent formulas, mm^2)
def area(s):
    d, sh = s['dims'], s['shape']
    if sh == 'rect': return d['b'] * d['h']
    if sh == 'circle': return math.pi * d['d'] ** 2 / 4
    if sh == 'RHS': return d['b'] * d['h'] - (d['b'] - 2 * d['t']) * (d['h'] - 2 * d['t'])   # sharp corners
    if sh == 'SHS': return d['b'] ** 2 - (d['b'] - 2 * d['t']) ** 2                          # sharp corners
    if sh == 'lippedChannel': return d['t'] * (d['h'] + 2 * d['b'] + 2 * d['c']) - 4 * d['t'] ** 2  # sharp corners
    return None   # other shapes not needed by this model

# ---------------------------------------------------------------- node integrity
issues = defaultdict(list)
ids = list(nodes)
grid_ix = defaultdict(list)
for n in p['nodes']: grid_ix[(round(n['x'] / SUSPECT), round(n['y'] / SUSPECT), round(n['z'] / SUSPECT))].append(n)
seen = set()
for n in p['nodes']:
    kx, ky, kz = round(n['x'] / SUSPECT), round(n['y'] / SUSPECT), round(n['z'] / SUSPECT)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for o in grid_ix[(kx + dx, ky + dy, kz + dz)]:
                    if o['id'] <= n['id'] or (n['id'], o['id']) in seen: continue
                    d = dist(P(n['id']), P(o['id']))
                    if d <= TOL: issues['DUPLICATE_NODE'].append(f"{n['id']} {o['id']} {d:.2f} mm")
                    elif d <= SUSPECT: issues['NEAR_DUPLICATE_NODE'].append(f"{n['id']} {o['id']} {d:.1f} mm")
                    seen.add((n['id'], o['id']))
used = Counter()
for m in members: used[m['startNode']] += 1; used[m['endNode']] += 1
orphan = [n for n in nodes if not used[n]]
missing_ref = [m['id'] for m in members if m['startNode'] not in nodes or m['endNode'] not in nodes]
no_story = [n['id'] for n in p['nodes'] if not n['storyId']]
grid_ref = sum(1 for n in p['nodes'] if n['grid'].get('x') or n['grid'].get('y'))

# ---------------------------------------------------------------- member integrity
pairs = Counter(tuple(sorted((m['startNode'], m['endNode']))) for m in members)
dupl = [k for k, v in pairs.items() if v > 1]
lens = {m['id']: dist(P(m['startNode']), P(m['endNode'])) for m in members}
zero = [k for k, v in lens.items() if v <= TOL]
short = [f'{k} {v:.0f} mm ({role(next(m for m in members if m["id"] == k))})' for k, v in lens.items() if TOL < v < 300]
rev_cols = [m['id'] for m in members if m['type'] == 'column' and nodes[m['startNode']]['z'] > nodes[m['endNode']]['z']]
bad_sec = [m['id'] for m in members if m['sectionId'] not in secs]
bad_mat = [m['id'] for m in members if m['materialId'] not in mats]
sec_mat_mismatch = [m['id'] for m in members if m['sectionId'] in secs and secs[m['sectionId']]['materialId'] != m['materialId']]
offsets = [m['id'] for m in members if m['offsets']['start'] or m['offsets']['end'] or any((m.get('levelOffsets') or {}).values())]

# ---------------------------------------------------------------- T-junctions: a member end lying inside another member (no shared node)
def seg_point(a, b, q):
    ab = [b[i] - a[i] for i in range(3)]; L2 = sum(c * c for c in ab)
    t = sum((q[i] - a[i]) * ab[i] for i in range(3)) / L2
    c = [a[i] + t * ab[i] for i in range(3)]
    return t, dist(c, q)
tj = []
for nid in nodes:
    if not used[nid]: continue
    q = P(nid)
    for m in members:
        if nid in (m['startNode'], m['endNode']): continue
        a, b = P(m['startNode']), P(m['endNode'])
        L = lens[m['id']]
        if L <= TOL: continue
        t, d = seg_point(a, b, q)
        if TOL < t * L < L - TOL and d <= SUSPECT:
            tj.append({'node': nid, 'lies_on': m['id'], 'role_of_host': role(m), 'distance_mm': round(d, 2),
                       'at_mm_from_start': round(t * L), 'members_at_node': [x['id'] for x in members if nid in (x['startNode'], x['endNode'])]})

# ---------------------------------------------------------------- crossings: two members cross without a node (3D, within SUSPECT)
def closest(a1, a2, b1, b2):
    u = [a2[i] - a1[i] for i in range(3)]; v = [b2[i] - b1[i] for i in range(3)]; w = [a1[i] - b1[i] for i in range(3)]
    A = sum(x * x for x in u); B = sum(u[i] * v[i] for i in range(3)); C = sum(x * x for x in v)
    D = sum(u[i] * w[i] for i in range(3)); E = sum(v[i] * w[i] for i in range(3))
    den = A * C - B * B
    if den < 1e-9: return None
    s = (B * E - C * D) / den; t = (A * E - B * D) / den
    if not (0 < s < 1 and 0 < t < 1): return None
    pa = [a1[i] + s * u[i] for i in range(3)]; pb = [b1[i] + t * v[i] for i in range(3)]
    return s * math.sqrt(A), t * math.sqrt(C), dist(pa, pb)
cross = []
for i, m in enumerate(members):
    for o in members[i + 1:]:
        if {m['startNode'], m['endNode']} & {o['startNode'], o['endNode']}: continue
        r = closest(P(m['startNode']), P(m['endNode']), P(o['startNode']), P(o['endNode']))
        if r and r[2] <= SUSPECT and TOL < r[0] < lens[m['id']] - TOL and TOL < r[1] < lens[o['id']] - TOL:
            cross.append({'a': m['id'], 'a_role': role(m), 'b': o['id'], 'b_role': role(o), 'gap_mm': round(r[2], 1)})

# ---------------------------------------------------------------- connectivity components
adj = defaultdict(set)
for m in members: adj[m['startNode']].add(m['endNode']); adj[m['endNode']].add(m['startNode'])
comp, cid = {}, 0
for n in nodes:
    if n in comp or not used[n]: continue
    cid += 1; st = [n]
    while st:
        x = st.pop()
        if x in comp: continue
        comp[x] = cid; st.extend(adj[x] - comp.keys())
groups = defaultdict(list)
for m in members: groups[comp[m['startNode']]].append(m['id'])
main = max(groups, key=lambda k: len(groups[k]))
minor = {k: v for k, v in groups.items() if k != main}
zmin = min(n['z'] for n in p['nodes'])
base_nodes = sorted({m['startNode'] for m in members if m['type'] == 'column' and nodes[m['startNode']]['z'] == zmin})

# ---------------------------------------------------------------- free member ends (node used by one member only)
free_ends = []
for nid, c in used.items():
    if c == 1 and nid not in base_nodes:
        m = next(x for x in members if nid in (x['startNode'], x['endNode']))
        free_ends.append({'node': nid, 'member': m['id'], 'role': role(m), 'z_mm': nodes[nid]['z']})

# ---------------------------------------------------------------- quantities (independent)
def clear_len(m):
    return lens[m['id']] - m['offsets']['start'] - m['offsets']['end']
qrows = []
for m in members:
    s = secs[m['sectionId']]; mt = mats[m['materialId']]; A = area(s); L = lens[m['id']]
    V = A * clear_len(m) if A else None
    mass = V * 1e-9 * mt['density'] if V is not None else None   # mm^3 -> m^3 x kg/m^3
    qrows.append({'id': m['id'], 'type': m['type'], 'role': role(m), 'section': s['name'], 'material_kind': mt['kind'],
                  'analytical_length_mm': round(L, 3), 'section_area_mm2': None if A is None else round(A, 3),
                  'gross_volume_m3': None if V is None else round(V * 1e-9, 6),
                  'mass_kg': None if mass is None else round(mass, 3),
                  'weight_kN_g9.80665': None if mass is None else round(mass * 9.80665 / 1000, 4)})
def poly_area(pts):
    return abs(sum(pts[i]['x'] * pts[(i + 1) % len(pts)]['y'] - pts[(i + 1) % len(pts)]['x'] * pts[i]['y'] for i in range(len(pts)))) / 2
slab_rows = []
for sl in p['slabs']:
    g = poly_area(sl['boundary']); o = sum(poly_area(x['boundary']) for x in sl['openings'])
    st = stories[sl['storyId']]
    t = sl['thickness'] + (sl.get('topping') or 0) if sl['kind'] == 'precast' else sl['thickness']
    vol = (g - o) * (sl.get('topping') if sl['kind'] == 'precast' else sl['thickness'])
    slab_rows.append({'id': sl['id'], 'name': sl['name'], 'kind': sl['kind'], 'story': st['name'], 'top_of_slab_m': (st['elevation'] + sl['levelOffset']) / 1000,
                      'thickness_mm': sl['thickness'], 'gross_area_m2': round(g / 1e6, 4), 'opening_area_m2': round(o / 1e6, 4),
                      'net_area_m2': round((g - o) / 1e6, 4), 'net_volume_m3': round(vol / 1e9, 5),
                      'mass_kg_density_of_material': round(vol / 1e9 * mats[sl['materialId']]['density'], 2),
                      'openings': ';'.join(f"{x['id']}:{x['kind']}" for x in sl['openings'])})

# ---------------------------------------------------------------- CSV schedules (Independent Extraction)
os.makedirs(os.path.join(BUNDLE, 'schedules'), exist_ok=True)
NOTE = '# INDEPENDENT EXTRACTION from ' + os.path.basename(SRC) + ' by automation/independent_audit.py (not produced by CIVILVERSE PRO). Provisional geometry quantities; not a BOQ; not analysis results.'
def write(name, rows, cols=None):
    cols = cols or (list(rows[0].keys()) if rows else ['(empty)'])
    with open(os.path.join(BUNDLE, 'schedules', name), 'w', newline='', encoding='utf-8-sig') as f:
        f.write(NOTE + '\n'); w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(rows)
write('nodes.csv', [{'id': n['id'], 'x_m': n['x'] / 1000, 'y_m': n['y'] / 1000, 'z_m': n['z'] / 1000, 'story': stories.get(n['storyId'], {}).get('name', ''),
                     'grid_x': n['grid'].get('x') or '', 'grid_y': n['grid'].get('y') or '', 'restraint': n['restraintId'] or 'NONE (no support assignment in v8 UI)', 'members': used[n['id']]} for n in p['nodes']])
write('members.csv', [{**{k: q[k] for k in ('id', 'type', 'role', 'section', 'material_kind', 'analytical_length_mm')},
                       'start': m['startNode'], 'end': m['endNode'], 'release': m['releaseId'] or '', 'offset_start_mm': m['offsets']['start'], 'offset_end_mm': m['offsets']['end'],
                       'level_offset_start_mm': (m.get('levelOffsets') or {}).get('start', ''), 'level_offset_end_mm': (m.get('levelOffsets') or {}).get('end', ''),
                       'cardinal_point': m.get('cardinalPoint', ''), 'rotation_rad': m['rotation'], 'component': comp[m['startNode']] if comp[m['startNode']] == main else f"ISOLATED-{comp[m['startNode']]}"}
                      for q, m in zip(qrows, members)])
write('materials.csv', [{'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'fc_MPa': m.get('fc', ''), 'fy_MPa': m.get('fy', ''), 'fu_MPa': m.get('fu', ''), 'E_MPa': m['E'],
                         'poisson': m.get('poisson', 'NOT IMPLEMENTED (rebar)'), 'density_kg_m3': m['density'], 'sample': m['sample'], 'source': m['source'],
                         'specimen_cube_or_cylinder': 'MISSING (schema v8 has no field)', 'verification': 'UNVERIFIED' if not m.get('verification') else 'present'} for m in p['materials']])
write('sections.csv', [{'id': s['id'], 'name': s['name'], 'shape': s['shape'], 'dims_mm': json.dumps(s['dims']), 'material': mats[s['materialId']]['name'],
                        'area_mm2_independent': None if area(s) is None else round(area(s), 2), 'sample': s.get('sample'), 'source': s.get('source', ''),
                        'members_using': sum(1 for m in members if m['sectionId'] == s['id'])} for s in p['sections']])
write('slabs.csv', slab_rows)
write('supports.csv', [{'node': n, 'x_m': nodes[n]['x'] / 1000, 'y_m': nodes[n]['y'] / 1000, 'z_m': nodes[n]['z'] / 1000,
                        'modelled_restraint': 'NONE (cannot be assigned in v8 UI)', 'PROPOSED_restraint': 'PINNED UX UY UZ (RX RY RZ free) — PROPOSAL, requires engineering review',
                        'note': 'Mode A superstructure; footing top assumed at -1.00 m'} for n in base_nodes])
write('releases.csv', [{'member': m['id'], 'role': role(m), 'release_id': m['releaseId']} for m in members if m['releaseId']])
write('quantities.csv', qrows)

# ---------------------------------------------------------------- summary
tot = lambda f: round(sum(r[f] for r in qrows if r[f] is not None), 4)
by_kind = defaultdict(lambda: [0, 0.0, 0.0])
for r in qrows:
    k = by_kind[(r['material_kind'], r['type'])]; k[0] += 1; k[1] += r['gross_volume_m3'] or 0; k[2] += r['mass_kg'] or 0
out = {
    'source': os.path.basename(SRC), 'schemaVersion': p['schemaVersion'], 'mergeTolerance_mm': TOL, 'suspect_distance_mm (proposal D-21, not approved)': SUSPECT,
    'counts': {'grids_x': len(p['grids']['x']), 'grids_y': len(p['grids']['y']), 'stories': len(p['stories']), 'nodes': len(nodes), 'members': len(members),
               'columns': sum(m['type'] == 'column' for m in members), 'beams': sum(m['type'] == 'beam' for m in members),
               'roof_members': sum(bool((m.get('metadata') or {}).get('roofFraming')) for m in members), 'by_role': Counter(role(m) for m in members),
               'slabs': len(p['slabs']), 'openings': sum(len(s['openings']) for s in p['slabs']), 'supports_assigned': sum(1 for n in p['nodes'] if n['restraintId']),
               'members_with_release': sum(1 for m in members if m['releaseId']), 'release_definitions': len(p['future']['endReleases'])},
    'nodes': {'duplicate': issues['DUPLICATE_NODE'], 'near_duplicate_within_suspect': issues['NEAR_DUPLICATE_NODE'], 'orphan': orphan, 'missing_ref_members': missing_ref,
              'without_story': len(no_story), 'with_grid_reference': grid_ref, 'base_nodes_lowest_level': base_nodes},
    'members': {'zero_length': zero, 'short_lt_300mm': short, 'duplicate_pairs': dupl, 'reversed_columns': rev_cols, 'invalid_section': bad_sec, 'invalid_material': bad_mat,
                'section_material_mismatch': sec_mat_mismatch, 'with_offsets': offsets},
    'connectivity': {'components': len(groups), 'main_component_members': len(groups[main]), 'isolated_components': minor,
                     'T_junctions_end_inside_member_without_node': tj, 'crossings_without_node_within_suspect': cross, 'free_member_ends': free_ends},
    'quantities': {'total_gross_member_volume_m3': tot('gross_volume_m3'), 'by_material_and_type': {f'{k[0]}/{k[1]}': {'count': v[0], 'gross_volume_m3': round(v[1], 4), 'mass_kg': round(v[2], 1)} for k, v in by_kind.items()},
                   'slab_net_volume_m3': round(sum(r['net_volume_m3'] for r in slab_rows), 4),
                   'note': 'GROSS: overlaps at joints (column/beam/slab) are NOT deducted; RC density 2400 kg/m3 is the app sample value; not a BOQ, not self weight'},
}
json.dump(out, open(os.path.join(BUNDLE, 'logs', 'independent-audit.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=list)
print(json.dumps({'counts': out['counts'], 'components': len(groups), 'isolated': {k: v for k, v in minor.items()}, 'T_junctions': len(tj), 'crossings': len(cross),
                  'free_ends': Counter(f['role'] for f in free_ends), 'near_dup': len(issues['NEAR_DUPLICATE_NODE']), 'dup': len(issues['DUPLICATE_NODE']), 'orphan': orphan,
                  'short': short[:8], 'qty': out['quantities']}, ensure_ascii=False, indent=0, default=list))
