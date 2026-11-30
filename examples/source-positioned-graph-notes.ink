@startuml
title Parcel handoff
class Request
class Dispatch
Request --> Dispatch : prepares
note left of Request #PaleGreen: Check the sender's details.
note bottom of Dispatch
  Retain the dispatch record.
  Confirm the delivery window in the journal.
end note
@enduml
