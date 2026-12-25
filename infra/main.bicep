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

module functionApp 'modules/functionApp.bicep' = {
  name: 'functionApp'
  params: {
    name: '${prefix}-${env}'
    location: location
    storageAccountName: storage.outputs.name
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
  }
}

var storageRoleIds = [
  'b7e6dc6d-f1e8-4753-8033-0f276bb0955b' // Blob Data Owner
  '974c5e8b-45b9-4653-ba55-5f855dd0fb88' // Queue Data Contributor
  '0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3' // Table Data Contributor
]

resource storageAccount 'Microsoft.Storage/storageAccounts@2026-09-01' existing = {
  name: storageName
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
