@startuml
title Parcel handoff
participant "注文サービス" as Order
participant "재고" as Stock
Order -> Stock : 在庫を予約
Stock --> Order : 확인
@enduml
