// Archiver 8 exposes ESM classes. Dynamic import also works from CommonJS.
async function createZipArchive() {
  const { ZipArchive } = await import('archiver');
  return new ZipArchive({ zlib: { level: 6 } });
}

module.exports = { createZipArchive };
