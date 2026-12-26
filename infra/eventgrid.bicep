// Deployed after the code: the subscription needs the function to exist.
targetScope = 'resourceGroup'

param storageAccountName string
param functionAppName string = 'func-docflow-dev'
param location string = resourceGroup().location

resource storage 'Microsoft.Storage/storageAccounts@2026-09-01' existing = {
  name: storageAccountName
}

resource functionApp 'Microsoft.Web/sites@2025-03-01' existing = {
  name: functionAppName
}

resource systemTopic 'Microsoft.EventGrid/systemTopics@2025-02-15' = {
  name: 'evgt-${storageAccountName}'
  location: location
  properties: {
    source: storage.id
    topicType: 'Microsoft.Storage.StorageAccounts'
  }
}

resource blobCreated 'Microsoft.EventGrid/systemTopics/eventSubscriptions@2025-02-15' = {
  parent: systemTopic
  name: 'invoice-blob-created'
  properties: {
    destination: {
      endpointType: 'AzureFunction' // addressed by resource id, no key needed
      properties: {
        resourceId: '${functionApp.id}/functions/onBlobCreated'
      }
    }
    filter: {
      includedEventTypes: [ 'Microsoft.Storage.BlobCreated' ]
      subjectBeginsWith: '/blobServices/default/containers/invoices/'
      subjectEndsWith: '.pdf'
    }
  }
}
