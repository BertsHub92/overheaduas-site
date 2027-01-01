// Archive: moves a pilot's old paperwork into "<pilot folder>/Archive" in Google Drive, where it is kept
// 3 years (the portal shows it to admins only). Add as its own script file next to Code.gs.
// Same rules as the portal (pilots.html, archiveInfo):
//   * an expired yearly Pilot Qualification Certificate (OVH-402), or
//   * expired (or, for recurrent training, older) AND replaced by a newer one of the same kind.
// Nothing is deleted; files are only moved. Runs whenever a pilot folder is opened or changed.
var ouasArchiveBase = pilotAction;
pilotAction = function (d) {
  var out = ouasArchiveBase(d);
  if (out && out.ok && /^(me\.get|pilot\.get|doc\.(upload|edit|delete))$/.test(d.action)) {
    try { ouasArchiveFiles(d, out); } catch (e) { console.log('archive: ' + e); }
  }
  return out;
};

function ouasArchiveFiles(d, out) {
  var docs = out.docs || [], ss = pilotBook(), props = PropertiesService.getScriptProperties();
  var pid = String(d.target || (d.pilot && d.pilot.id) || '');
  if (d.action === 'doc.edit' || d.action === 'doc.delete') { var rr = findRow(ss.getSheetByName('Documents'), 'Doc ID', d.docId); if (rr) pid = String(rr.obj['Pilot ID']); }
  var ids = ouasArchivedIds(docs).filter(function (id) { return !props.getProperty('arch_' + id); });
  if (!ids.length) return;
  var pr = findRow(ss.getSheetByName('Pilots'), 'Pilot ID', pid);
  var arch = folder(pilotFolder(pr ? pr.obj['Name'] : pid, pid), 'Archive');
  ids.forEach(function (id) {
    try { DriveApp.getFileById(String(id)).moveTo(arch); props.setProperty('arch_' + id, '1'); } catch (e) { console.log('archive ' + id + ': ' + e); }
  });
}

function ouasArchivedIds(docs) {
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var dt = function (v) {
    if (v instanceof Date) return v;
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(v || '')); return m ? new Date(+m[3], +m[1] - 1, +m[2]) : null;
  };
  var kind = function (x) {
    if (x.type === 'Drone registration') return 'reg|' + String(x.reg || x.aircraft || '').toLowerCase().replace(/\s+/g, '');
    if (x.type === 'Recurrent training certificate') return 'rec';
    if (x.type === 'Other certificate') return 'oth|' + String(x.title || '').toLowerCase().replace(/\b(19|20)\d\d\b/g, '').replace(/[^a-z]+/g, '');
    return '';
  };
  return docs.filter(function (x) {
    var exp = dt(x.expires), up = dt(x.uploaded), expired = exp && exp < today;
    if (x.type === 'Other certificate' && /Pilot Qualification Certificate/i.test(x.title || '')) return !!expired;
    if (!kind(x) || !(expired || x.type === 'Recurrent training certificate')) return false;
    return docs.some(function (o) {
      return o !== x && kind(o) === kind(x) && ((dt(o.expires) || 0) > (exp || 0) || (!exp && (dt(o.uploaded) || 0) > (up || 0)));
    });
  }).map(function (x) { return x.id; });
}
