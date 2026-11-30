
## Measure a document in the SDK

Use the family's layout function to measure the body. Pass its dimensions
and the same drawing backend to `layoutDocument`. The returned `body`
rectangle places the family on the page and the `blocks` array locates the
measured title, legend and other annotations.

```sh
node examples/document-layout.mjs excalidraw
```

[Runnable SDK measurement](../examples/document-layout.mjs)
