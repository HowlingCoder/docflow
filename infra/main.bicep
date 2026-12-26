targetScope = 'resourceGroup'

@description('Short project prefix, used for readable names')
param prefix string = 'docflow'

@description('Environment name, e.g. dev')
param env string = 'dev'

param location string = resourceGroup().location

// uniqueString is deterministic: same resource group id -> same suffix on every deploy
var suffix = uniqueString(resourceGroup().id)

// Storage account names: 3-24 chars, lowercase letters and digits only, globally unique
var storageName = take('${prefix}${env}${suffix}', 24)
var serviceBusName = take('${prefix}${env}${suffix}', 24)

module storage 'modules/storage.bicep' = {
  name: 'storage'
  params: {
    name: storageName
    location: location
  }
}

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    name: '${prefix}-${env}'
    location: location
  }
}

module serviceBus 'modules/serviceBus.bicep' = {
  name: 'serviceBus'
  params: {
    name: serviceBusName
    location: location
  }
}

// Static Web Apps exist only in a few regions, so the location is fixed
module staticWebApp 'modules/staticWebApp.bicep' = {
  name: 'staticWebApp'
  params: {
    name: 'stapp-${prefix}-${env}'
    location: 'eastus2'
  }
}

module functionApp 'modules/functionApp.bicep' = {
  name: 'functionApp'
  params: {
    name: '${prefix}-${env}'
    location: location
    storageAccountName: storage.outputs.name
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    serviceBusConnectionString: serviceBus.outputs.fullyQualifiedNamespace
    frontendUrl: staticWebApp.outputs.url
    approvalTimeoutMinutes: 2 // short, so the demo can show a timeout
  }
}

var storageRoleIds = [
  'b7e6dc6d-f1e8-4753-8033-0f276bb0955b' // Blob Data Owner
  '974c5e8b-45b9-4653-ba55-5f855dd0fb88' // Queue Data Contributor
  '0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3' // Table Data Contributor
]

var serviceBusRoleIds = [
  '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39' // Service Bus Data Sender
  '4f6d3b9b-027b-4f4c-9142-0e5a2a2247e0' // Service Bus Data Receiver
]

resource storageAccount 'Microsoft.Storage/storageAccounts@2026-09-01' existing = {
  name: storageName
}

resource serviceBusNamespace 'Microsoft.ServiceBus/namespaces@2024-01-01' existing = {
  name: serviceBusName
}

resource roleAssignments 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for roleId in storageRoleIds: {
    name: guid(storageAccount.id, roleId)
    scope: storageAccount
    properties: {
      roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleId)
      principalId: functionApp.outputs.principalId
      principalType: 'ServicePrincipal'
    }
  }
]

resource serviceBusRoleAssignments 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for roleId in serviceBusRoleIds: {
    name: guid(serviceBusNamespace.id, roleId)
    scope: serviceBusNamespace
    properties: {
      roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleId)
      principalId: functionApp.outputs.principalId
      principalType: 'ServicePrincipal'
    }
  }
]

module githubIdentity 'modules/githubIdentity.bicep' = {
  name: 'githubIdentity'
  params: {
    name: 'id-${prefix}-${env}'
    location: location
  }
}

// Contributor on this resource group only: enough to deploy code, cannot grant roles
var contributorRoleId = 'b24988ac-6180-42a0-ab88-20f7382dd24c'

resource githubRoleAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(resourceGroup().id, 'github', contributorRoleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', contributorRoleId)
    principalId: githubIdentity.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

output githubClientId string = githubIdentity.outputs.clientId
