# Timing message paint and links

Set `style` on a Timing message to choose its shaft paint and caption
appearance. Timing messages use the shared `EdgeStyle` contract.
`hidden: true` suppresses the shaft while keeping the authored
occurrences and caption. Set `link` on the message to make its caption
and painted geometry open the same destination.

```sh
npm run examples -- timing-message-style
```

[Loan desk processing example](../examples/timing-message-style.json) · [Shared edge styles](edge-style-contract.md) · [OMG UML 2.5.1 §17.11.1.1, Timing diagram nodes and paths](https://www.omg.org/spec/UML/2.5.1/PDF)
