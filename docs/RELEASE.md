# Release NamiStack for Windows

The installer gives users the Explorer shortcut and automatic updates. Installed copies check [GitHub Releases](https://github.com/JStaRFilms/namistack/releases) at startup and every six hours, then install downloaded updates when the app closes. **Check for updates** runs the check on demand.

Portable users download a new portable EXE for each update. To switch to automatic updates, run the setup EXE once.

## Optional studio signing

NamiStack follows the Windows signing workflow in Takomi Code, the studio's fork of T3 Code. If the studio sets up Azure Artifact Signing, configure the studio's own profile for the NamiStack repository. [Microsoft's signing integration guide](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-signing-integrations)

With none of the signing secrets set, GitHub builds unsigned releases. Installed copies use the installer checksum published by GitHub. Windows may warn about the unsigned downloads. [Microsoft's SmartScreen guide](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)

1. Use the studio's verified Artifact Signing account and Public Trust certificate profile.
2. Create or choose a Microsoft Entra service principal. Grant it the **Artifact Signing Certificate Profile Signer** role at the certificate profile scope.
3. Add these GitHub Actions secrets to `JStaRFilms/namistack`.

| Secret | Value |
| --- | --- |
| `AZURE_TENANT_ID` | Entra tenant ID |
| `AZURE_CLIENT_ID` | Entra application ID |
| `AZURE_CLIENT_SECRET` | Entra client secret value |
| `AZURE_TRUSTED_SIGNING_ENDPOINT` | Regional HTTPS endpoint for the account |
| `AZURE_TRUSTED_SIGNING_ACCOUNT_NAME` | Signing account name |
| `AZURE_TRUSTED_SIGNING_CERTIFICATE_PROFILE_NAME` | Public Trust profile name |
| `AZURE_TRUSTED_SIGNING_PUBLISHER_NAME` | Full signing certificate subject, exactly as Windows reports it |

To get the publisher subject, read an EXE signed by the same studio profile.

```powershell
(Get-AuthenticodeSignature -LiteralPath '.\studio-signed.exe').SignerCertificate.Subject
```

Set all seven secrets together. Once signed builds are published, keep signing future releases with the same certificate subject. Installed signed copies use that subject to verify updates and reject unsigned releases. The workflow verifies signatures and timestamps when a signing profile is configured.

## Publish an update

1. Set the intended version in `package.json` and commit the release changes.
2. Run `pnpm typecheck` and `pnpm build`. Smoke-test compression, the Explorer shortcut, and update checks on Windows.
3. Create an annotated tag on the reviewed commit. Prefix the version with `v` and use the tag message for the public release notes. Push the tag to GitHub.

```powershell
$tag = 'v' + (Get-Content package.json -Raw | ConvertFrom-Json).version
git tag -a --cleanup=verbatim $tag
git push origin $tag
```

The release workflow takes the release notes from the tag and uploads the setup EXE, the portable EXE, the setup blockmap, and `latest.yml` to the same public release. Package and tag versions must match. Leave the generated filenames as they are because the update metadata refers to them. [Release workflow](../.github/workflows/release.yml)

For the first installer release, download and run the setup EXE. Verify the live update path with the next release by starting the older installed build, checking for updates, closing the app, and confirming that the new version launches afterward.

## Build locally

Run `pnpm dist:win` for the installer and portable EXE or `pnpm dist:portable` for the portable EXE alone. Local builds land in `release/` and leave the automatic update feed disabled.
