const fs = require('node:fs')
const semver = require('semver')

const { parseBilingualReleaseNotes, readBuilderReleaseNotes } = require('./hotfix-release-notes')

function prepareMetadata(manifest, builder, { TARGET_VERSION, NOTES_EN, NOTES_ZH }) {
  if (!semver.valid(TARGET_VERSION) || !semver.gt(TARGET_VERSION, manifest.version))
    throw new Error('Expected a newer release version')
  const notes = ['<!--LANG:en-->', NOTES_EN?.trim(), '<!--LANG:zh-CN-->', NOTES_ZH?.trim(), '<!--LANG:END-->']
    .join('\n')
    .replace(/\r\n?/g, '\n')
  parseBilingualReleaseNotes(notes)
  const { lines, start, end } = readBuilderReleaseNotes(builder)
  const replacement = notes.split('\n').map((line) => (line ? `    ${line}` : ''))
  return {
    manifest: { ...manifest, version: TARGET_VERSION },
    builder: [...lines.slice(0, start), ...replacement, ...lines.slice(end)].join('\n').trimEnd() + '\n'
  }
}

if (require.main === module) {
  const prepared = prepareMetadata(
    JSON.parse(fs.readFileSync('package.json', 'utf8')),
    fs.readFileSync('electron-builder.yml', 'utf8'),
    process.env
  )
  fs.writeFileSync('package.json', JSON.stringify(prepared.manifest, null, 2) + '\n')
  fs.writeFileSync('electron-builder.yml', prepared.builder)
}

module.exports = { prepareMetadata }
