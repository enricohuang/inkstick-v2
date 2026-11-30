@startuml
left to right direction
class Order {
  +id: Integer
  +submit()
}
class Invoice {
  +orderId: Integer
  +record()
}
Order::id --> Invoice::orderId : copies key
"Order::submit()" ..> "Invoice::record()" : registers invoice
@enduml
