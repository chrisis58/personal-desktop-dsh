import { commitMica, desktopExecutableArchive } from './mica-installer.js'

const archive = desktopExecutableArchive()
if (archive) {
  try {
    const { status } = await commitMica(archive, 30 * 60 * 1000)
    process.exitCode = status === 'installed' ? 0 : 1
  } catch {
    process.exitCode = 1
  }
}
