param name string
param location string

// GitHub Actions signs in as this identity, without any stored secret
resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: name
  location: location
}

// Trust only tokens from this repository on the main branch.
// The numbers are GitHub's immutable owner and repository ids.
resource githubCredential 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30' = {
  parent: identity
  name: 'github-main'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:HowlingCoder@6118201/docflow@1503350000:ref:refs/heads/main'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}

output clientId string = identity.properties.clientId
output principalId string = identity.properties.principalId
