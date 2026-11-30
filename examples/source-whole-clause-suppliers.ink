@startuml
class Counter {
  +status: Status
}
class Before
Before --> Counter::status : read displayed row
class Review implements Counter::status
class After
After --> Counter::status : reference whole supplier
@enduml
