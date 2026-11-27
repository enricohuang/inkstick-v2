diagram component
skinparam componentStyle uml1
component Fulfillment {
  component Picker
}
[Work queue] as Queue
artifact "Dispatch contract" as Contract
Picker --> Queue : Enqueue
Queue ..> Contract
