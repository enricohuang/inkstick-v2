@startuml
participant "Loading desk" as Desk
participant "Dispatch register" as Register

Desk -> Register: Check the pallet identifier
note right [[https://example.org/dispatch/intake]] : Record the intake
/ hnote left of Desk : Keep the handwritten form
newpage Final review
Register <- Desk: Send the corrected count
note left
  Check the [[https://example.org/dispatch/schedule delivery schedule]].
end note
@enduml
