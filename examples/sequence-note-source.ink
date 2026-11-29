@startuml
skinparam topurl https://example.org/dispatch/
participant "Loading desk" as Desk
participant "Dispatch register" as Register

note across: Review [[schedule the delivery schedule]]
note over Desk [[intake{Intake instructions}]] : Read the label
/ note over Register : File the receipt
rnote over Desk, Register
  Record the count.
  Verify the pallet identifier.
end rnote
@enduml
