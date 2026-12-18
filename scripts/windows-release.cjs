const { build } = require('../package.json');

const signingVariables = [
  'AZURE_TENANT_ID',
  'AZURE_CLIENT_ID',
  'AZURE_CLIENT_SECRET',
  'AZURE_TRUSTED_SIGNING_ENDPOINT',
  'AZURE_TRUSTED_SIGNING_ACCOUNT_NAME',
  'AZURE_TRUSTED_SIGNING_CERTIFICATE_PROFILE_NAME',
  'AZURE_TRUSTED_SIGNING_PUBLISHER_NAME'
];

const missing = signingVariables.filter((name) => !process.env[name]?.trim());
if (missing.length && missing.length !== signingVariables.length) {
  throw new Error(`Missing Windows signing settings: ${missing.join(', ')}`);
}

module.exports = {
  ...build,
  publish: {
    provider: 'github',
    owner: 'JStaRFilms',
    repo: 'namistack'
  },
  win: {
    ...build.win,
    ...(missing.length ? {} : {
      forceCodeSigning: true,
      azureSignOptions: {
        endpoint: process.env.AZURE_TRUSTED_SIGNING_ENDPOINT,
        codeSigningAccountName: process.env.AZURE_TRUSTED_SIGNING_ACCOUNT_NAME,
        certificateProfileName: process.env.AZURE_TRUSTED_SIGNING_CERTIFICATE_PROFILE_NAME,
        publisherName: process.env.AZURE_TRUSTED_SIGNING_PUBLISHER_NAME
      }
    })
  }
};
