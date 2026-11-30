@startuml
state Paused
state Preparing {
  state Waiting
  state Packing
  Waiting --> Packing : assemble
  --
  state Verifying
  state Labeled
  Verifying --> Labeled : print
}
Paused --> Preparing[H*] : resume
Preparing[H] <-- Paused : review
@enduml
