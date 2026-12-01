@startuml
set separator ::
component "Dispatch cart" as Cart
package Site {
  rectangle "Shift office" as Crate {
    portin "Signed receipt" as gate
  }
}
Cart --> "Site::Crate::gate" : known reception
Cart --> "North::Dock" : reserve reception
@enduml
