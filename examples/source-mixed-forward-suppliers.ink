@startuml
allowmixing
class Poller implements Channel
component "Draft channel" as Channel
component LiveChannel
class Writer implements LiveChannel
@enduml
