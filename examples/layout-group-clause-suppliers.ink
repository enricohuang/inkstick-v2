@startuml
interface Existing
class Outside implements Existing
together {
  class Checker implements Existing, Validator
  together {
    class Formatter extends LayoutBase
    class Reporter extends LayoutBase
  }
}
class LayoutBase
@enduml
