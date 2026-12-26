// There is no Event Grid emulator, so the dev server sends the event itself.
import type { Plugin } from 'vite'

export function devEventGrid(functionsHost: string): Plugin {
  const webhook = `${functionsHost}/runtime/webhooks/eventgrid?functionName=onBlobCreated`

  async function send(invoiceId: string) {
    const event = {
      id: crypto.randomUUID(),
      topic: 'local',
      eventType: 'Microsoft.Storage.BlobCreated',
      subject: `/blobServices/default/containers/invoices/blobs/${invoiceId}.pdf`,
      eventTime: new Date().toISOString(),
      dataVersion: '1',
      data: {},
    }
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'aeg-event-type': 'Notification', 'content-type': 'application/json' },
      body: JSON.stringify([event]),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
  }

  return {
    name: 'docflow-dev-eventgrid',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const id = req.method === 'POST' && /^\/api\/invoices\/([^/?]+)$/.exec(req.url ?? '')?.[1]
        if (id) {
          res.on('finish', () => {
            if (res.statusCode !== 202) return
            send(id).catch((error) => server.config.logger.error(`Event Grid event for ${id} failed: ${error}`))
          })
        }
        next()
      })
    },
  }
}
