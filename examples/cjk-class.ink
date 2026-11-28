@startuml
title Inventory records
class "倉庫" as Warehouse {
  在庫: Integer
}
class "주문" as Order
Warehouse -- Order : 出荷
@enduml
