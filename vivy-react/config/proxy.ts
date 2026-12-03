import type { IncomingMessage, ServerResponse } from 'node:http'

/**
 * @name 代理的配置
 * @doc https://umijs.org/docs/guides/proxy
 */
export default {
  '/api/ai/': {
    target: 'http://localhost:9201',
    changeOrigin: true,
    pathRewrite: { '^/api': '' },
    // 浏览器断开时代理只断掉自己这一侧，不会通知上游，服务端会继续跑到结束
    // 这里主动销毁上游响应，让本地与生产 nginx 的断连行为一致
    onProxyRes: (proxyRes: IncomingMessage, _req: IncomingMessage, res: ServerResponse) => {
      res.on('close', () => {
        if (!res.writableFinished) proxyRes.destroy()
      })
    },
  },
  '/api/': {
    target: 'http://localhost:9200',
    changeOrigin: true,
    pathRewrite: { '^/api': '' },
  },
  '/uploads/': {
    target: 'http://localhost:9200',
    changeOrigin: true,
  },
}
