@startuml
class "Warehouse receipt" as Receipt #back:Wheat;header:LightBlue|LightCyan;line:SteelBlue;line.bold;text:DarkBlue {
  + manifest: String
  + verify()
}
class "Dispatch order" as Order #wheat ##[dashed]steelblue
Order --> Receipt
@enduml
