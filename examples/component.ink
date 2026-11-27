diagram component
component Fulfillment {
  component Picker
}
[Work queue] as Queue
artifact "Dispatch contract" as Contract
Picker --> Queue : Enqueue
Queue ..> Contract
