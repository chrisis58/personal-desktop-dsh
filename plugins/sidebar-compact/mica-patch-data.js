// Byte offsets are release-specific. Match the entire archive before using them.
const desktop022 = {
  "version": "0.2.2-rc.5",
  "originalArchiveHash": "83056cd15d2bd3d42c076362dfb07d2c4b920d579f1c374680dd34bbf2a2877d",
  "patchedArchiveHash": "ce8608efd61fe2875c03edb3b2db92d4703b5174d301722eff4eacd1b66a3540",
  "originalSize": 209083007,
  "patchedSize": 210072584,
  "entries": {
    "main.js": {
      "originalHash": "837418111658dcc404ab991957dc3143af4c25dacf2781362a8785ee368fbb25",
      "patchedHash": "66bf1af95bd321dae25163961dc60ae6891dc614917cd19cf42c93d4924f8b26",
      "edits": [
        {
          "start": 969,
          "end": 1030,
          "text": "import { cpus, homedir, release as systemRelease, totalmem, userInfo } from \"node:os\";\n"
        },
        {
          "start": 788755,
          "end": 788912,
          "text": "* windowsAppearance IPC. The Windows caption follows the effective light/dark\n* theme; macOS uses this fill while minimized or hidden.\n"
        },
        {
          "start": 789667,
          "end": 789667,
          "text": "const workspaceUsesMica = process.platform === \"win32\" && Number(systemRelease().split(\".\")[2]) >= 22621;\nfunction workspaceBackgroundFill() {\n\treturn workspaceUsesMica ? \"#00000000\" : chromeFallbackFill();\n}\n"
        },
        {
          "start": 789731,
          "end": 789731,
          "text": "\tconst useMica = primary && workspaceUsesMica;\n"
        },
        {
          "start": 789889,
          "end": 789931,
          "text": "\t\t\tbackgroundColor: workspaceBackgroundFill(),\n\t\t\t...useMica ? { backgroundMaterial: \"mica\" } : {},\n"
        },
        {
          "start": 790374,
          "end": 790374,
          "text": "\t\t\t...useMica ? { additionalArguments: [\"--dsh-windows-mica\"] } : {},\n"
        },
        {
          "start": 791155,
          "end": 791234,
          "text": "\t\t\tif (!window.isDestroyed()) window.setBackgroundColor(workspaceBackgroundFill());\n"
        },
        {
          "start": 838333,
          "end": 838418,
          "text": "\t\tif (process.platform === \"win32\") window.setBackgroundColor(workspaceBackgroundFill());\n"
        }
      ]
    },
    "preload-app.cjs": {
      "originalHash": "cca56f6da8272f4b78b708a285816fcfd567e701f1248eab777d3943c50e233e",
      "patchedHash": "f9420ad77b4ebacc07a341fa5dfb2ab28c554326211468216c509af0b90bebad",
      "edits": [
        {
          "start": 127733,
          "end": 127733,
          "text": "\t\troot.toggleAttribute(\"data-dsh-windows-mica\", process.argv?.includes(\"--dsh-windows-mica\") === true);\n"
        }
      ]
    }
  }
}

const desktop030 = {
  "version": "0.3.0-rc.4",
  "originalArchiveHash": "715c9f5238f0a22f374506f3c529efb6f5085119703e8a7acc47e1982f58f80e",
  "patchedArchiveHash": "a49462a2469fcd11cd381e5dfdbc4248c25bfd717e20c9314cc871471d7e7a57",
  "originalSize": 244857701,
  "patchedSize": 246054100,
  "entries": {
    "main.js": {
      "originalHash": "51e29e769a85d4ff5181d9e9d838d981b98f292844ba690da335a8a1733c7b10",
      "patchedHash": "9a8b7c7400bdeb561c35deca375f44005c06bfe9ddb4780f1e94ab6d432b03b0",
      "edits": [
        {
          "start": 1047,
          "end": 1107,
          "text": "import { cpus, homedir, release as systemRelease, totalmem, userInfo } from \"node:os\";"
        },
        {
          "start": 986818,
          "end": 986974,
          "text": "* windowsAppearance IPC. Mica workspace windows keep a transparent base."
        },
        {
          "start": 987730,
          "end": 987793,
          "text": "const workspaceUsesMica = process.platform === \"win32\" && Number(systemRelease().split(\".\")[2]) >= 22621;\nfunction workspaceBackgroundFill() {\n\treturn workspaceUsesMica ? \"#00000000\" : chromeFallbackFill();\n}\nfunction createWindow(preload, show = false, primary = false) {"
        },
        {
          "start": 987952,
          "end": 987993,
          "text": "\t\t\tbackgroundColor: workspaceBackgroundFill(),\n\t\t\t...workspaceUsesMica ? { backgroundMaterial: \"mica\" } : {},"
        },
        {
          "start": 988558,
          "end": 988581,
          "text": "\t\t\t...primary && workspaceUsesMica ? { additionalArguments: [\"--dsh-windows-mica\"] } : {},\n\t\t\twebviewTag: primary,"
        },
        {
          "start": 989248,
          "end": 989323,
          "text": "if (!window.isDestroyed()) window.setBackgroundColor(workspaceBackgroundFill());"
        },
        {
          "start": 1039841,
          "end": 1039923,
          "text": "if (process.platform === \"win32\") window.setBackgroundColor(workspaceBackgroundFill());"
        }
      ]
    },
    "preload-app.cjs": {
      "originalHash": "2e6c749ec60ff7109dcd344f673d29457d57fb83acfa4a7ded94bb68e775b358",
      "patchedHash": "86d965bccb33f7db059e6953ef87ee63287c9b1ca9efc4c005a8634d255d4b62",
      "edits": [
        {
          "start": 128263,
          "end": 128299,
          "text": "\t\troot.dataset.windowsTitlebar = \"\";\n\t\troot.toggleAttribute(\"data-dsh-windows-mica\", process.argv?.includes(\"--dsh-windows-mica\") === true);"
        }
      ]
    }
  }
}

export const micaPatches = [desktop030, desktop022]
