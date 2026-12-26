param name string
param location string

resource namespace 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: name
  location: location
  sku: {
    name: 'Standard' // Basic has no topics
    tier: 'Standard'
  }
  properties: {
    disableLocalAuth: true // no SAS keys, managed identity only
  }
}

resource topic 'Microsoft.ServiceBus/namespaces/topics@2024-01-01' = {
  parent: namespace
  name: 'invoice-approved'
}

resource erpSubscription 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: topic
  name: 'erp'
  properties: {
    maxDeliveryCount: 10
  }
}

resource accountingSubscription 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: topic
  name: 'accounting'
  properties: {
    maxDeliveryCount: 10
  }
}


output name string = namespace.name
output fullyQualifiedNamespace string = '${name}.servicebus.windows.net'
