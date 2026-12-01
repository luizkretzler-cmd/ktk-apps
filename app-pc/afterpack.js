// Coloca o ícone e os dados de versão no .exe sem precisar de wine (usa resedit, JS puro).
const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');

exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const info = ctx.packager.appInfo;
  const exe = path.join(ctx.appOutDir, `${info.productFilename}.exe`);
  const icoPath = path.join(ctx.packager.info.projectDir, 'icon.ico');

  const data = fs.readFileSync(exe);
  const pe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(pe);

  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries, groupId, lang, ico.icons.map((i) => i.data)
  );

  const vers = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  for (const v of vers) {
    const langs = v.getAllLanguagesForStringValues();
    for (const l of langs) {
      v.setStringValues(l, {
        FileDescription: info.productName,
        ProductName: info.productName,
        CompanyName: 'KtK',
        LegalCopyright: 'KtK',
        OriginalFilename: `${info.productFilename}.exe`,
        InternalName: info.productName,
      });
    }
    const [a,b,c]=info.version.split('.').map(Number);
    v.setFileVersion(a, b, c, 0, 1033);
    v.setProductVersion(a, b, c, 0, 1033);
    v.outputToResourceEntries(res.entries);
  }

  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('  • ícone e versão aplicados em', path.basename(exe));
};
