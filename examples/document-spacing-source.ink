<style>
  title { Padding 6 18; Margin 0 0 14; }
  classDiagram {
    legend {
      BackgroundColor AliceBlue
      LineColor #3e7180
      Padding "8 18 8 12"
      Margin 3 10 5 0
    }
  }
</style>
title Drawer assignment
legend bottom right
Store each sample in its assigned drawer.
Return the inventory slip after closing it.
end legend
class Sample
class Drawer
Sample -- Drawer
