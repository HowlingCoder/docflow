param name string
param location string
param storageAccountName string
param serviceBusConnectionString string
param frontendUrl string
param appInsightsConnectionString string
param approvalTimeoutMinutes int = 1440

// 'existing' references a resource that is deployed elsewhere (no new deployment)
resource storage 'Microsoft.Storage/storageAccounts@2026-09-01' existing = {
  name: storageAccountName
}

resource plan 'Microsoft.Web/serverfarms@2025-03-01' = {
  name: 'plan-${name}'
  location: location
  kind: 'functionapp'
  sku: {
    name: 'FC1'
    tier: 'FlexConsumption'
  }
  properties: {
    reserved: true // Linux
  }
}

resource functionApp 'Microsoft.Web/sites@2025-03-01' = {
  name: 'func-${name}'
  location: location
  kind: 'functionapp,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    functionAppConfig: {
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${storage.properties.primaryEndpoints.blob}app-package'
          authentication: {
            type: 'SystemAssignedIdentity'
          }
        }
      }
      scaleAndConcurrency: {
        maximumInstanceCount: 10
        instanceMemoryMB: 2048
      }
      runtime: {
        name: 'node'
        version: '22'
      }
    }
    siteConfig: {
      // only the frontend may call the API from a browser
      cors: {
        allowedOrigins: [ frontendUrl ]
      }
      appSettings: [
        // identity-based connection: no key, the runtime uses the managed identity
        { name: 'AzureWebJobsStorage__accountName', value: storage.name }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
        { name: 'INVOICE_CONTAINER', value: 'invoices' }
        { name: 'THUMBNAIL_CONTAINER', value: 'thumbnails' }
        { name: 'THUMBNAIL_QUEUE', value: 'thumbnail-jobs' }
        { name: 'APPROVAL_TIMEOUT_MINUTES', value: string(approvalTimeoutMinutes) }
        { name: 'SERVICE_BUS_CONNECTION__fullyQualifiedNamespace', value: serviceBusConnectionString }
      ]
    }
  }
}

output principalId string = functionApp.identity.principalId
output functionAppName string = functionApp.name
