# React Rework

Pick anything on your page and change its props, state and code while you look at it. It runs inside your Next.js app, only during development.

## Install

```bash
npm i -D react-rework
```

It needs Next.js 16 and React 19.2, or later.

## Set up

Import it in `instrumentation-client.ts`, next to your `app` folder:

```ts
import "react-rework"
```

Then wrap your config in `next.config.ts`, which lets the tool open and save your files:

```ts
import { withReactRework } from "react-rework/next"

export default withReactRework({
  // your Next.js config
})
```

Restart the dev server, and a round button shows up in the corner of your page. Nothing ships in a production build.

## License

MIT. Some parts are adapted from [DialKit](https://github.com/joshpuckett/dialkit), also MIT.
