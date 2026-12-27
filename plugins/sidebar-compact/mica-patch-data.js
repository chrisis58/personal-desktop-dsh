// Byte offsets are release-specific. Match the entire archive before using them.
const desktop040 = {
  "version": "0.4.0-rc.1",
  "originalArchiveHash": "b641e38981f3dd26b1bc872d364df14f9958c06f31cde0dd9c8165cdb5108b29",
  "patchedArchiveHash": "2cb4af84ad282e146b1da1ff82f7fe54ea7ef682f5b507758f3ce08dc1c62853",
  "originalSize": 248395180,
  "patchedSize": 249676229,
  "entries": {
    "main.js": {
      "originalHash": "980a9c33a88355ff92a39787dbd85f7c89676ff7abdc1d49887c732527ff5fd6",
      "patchedHash": "4959f003f071a8a1bce43ae6d24e1193208998ff0e9740f66db1d167e50d66cb",
      "edits": [
        {
          "start": 1280,
          "end": 1340,
          "text": "import { cpus, homedir, release as systemRelease, totalmem, userInfo } from \"node:os\";"
        },
        {
          "start": 1039482,
          "end": 1039638,
          "text": "* windowsAppearance IPC. Mica workspace windows keep a transparent base."
        },
        {
          "start": 1040394,
          "end": 1040457,
          "text": "const workspaceUsesMica = process.platform === \"win32\" && Number(systemRelease().split(\".\")[2]) >= 22621;\nfunction workspaceBackgroundFill() {\n\treturn workspaceUsesMica ? \"#00000000\" : chromeFallbackFill();\n}\nfunction createWindow(preload, show = false, primary = false) {"
        },
        {
          "start": 1040717,
          "end": 1040758,
          "text": "\t\t\tbackgroundColor: workspaceBackgroundFill(),\n\t\t\t...workspaceUsesMica ? { backgroundMaterial: \"mica\" } : {},"
        },
        {
          "start": 1041323,
          "end": 1041346,
          "text": "\t\t\t...primary && workspaceUsesMica ? { additionalArguments: [\"--dsh-windows-mica\"] } : {},\n\t\t\twebviewTag: primary,"
        },
        {
          "start": 1042358,
          "end": 1042433,
          "text": "if (!window.isDestroyed()) window.setBackgroundColor(workspaceBackgroundFill());"
        },
        {
          "start": 1096996,
          "end": 1097078,
          "text": "if (process.platform === \"win32\") window.setBackgroundColor(workspaceBackgroundFill());"
        }
      ]
    },
    "preload-app.cjs": {
      "originalHash": "e5e5ac2916ff556ad53de4eb0000d82b58a3af85f0368c6b2585187d56f05ff0",
      "patchedHash": "d75ce6bbf851d6e78656cfa9851c9b61cc87b1ea3d7c2d8677389466308ad995",
      "edits": [
        {
          "start": 155613,
          "end": 155649,
          "text": "\t\troot.dataset.windowsTitlebar = \"\";\n\t\troot.toggleAttribute(\"data-dsh-windows-mica\", process.argv?.includes(\"--dsh-windows-mica\") === true);"
        }
      ]
    }
  }
}

export const micaPatches = [desktop040]
