import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from '@tanstack/react-router'
import stylesUrl from '../styles.css?url'
import fontUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import { appearanceScript } from '../components/library/appearance-bootstrap'
export const Route = createRootRoute({
  head: () => ({
    links: [
      { rel: 'stylesheet', href: stylesUrl },
      {
        rel: 'preload',
        href: fontUrl,
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
    ],
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Personal Library' },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          id="library-appearance"
          dangerouslySetInnerHTML={{ __html: appearanceScript }}
        />
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
})
