package inkstick.smetana;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import h.*;
import smetana.core.*;
import static smetana.core.Macro.*;
import static gen.lib.cgraph.graph__c.*;
import static gen.lib.cgraph.node__c.*;
import static gen.lib.cgraph.edge__c.*;
import static gen.lib.cgraph.attr__c.*;

/** Inkstick's original measured-box protocol adapter. Calls public low-level
 * Smetana APIs only; no PlantUML source reader, model, fonts or renderer. */
public final class InkstickSmetanaBridge {
  private static void set(Globals globals, ST_Agobj_s object, String key, String value) {
    agsafeset(globals, object, new CString(key), new CString(value), new CString(""));
  }
  private static double number(String value) {
    double parsed = Double.parseDouble(value);
    if (!Double.isFinite(parsed) || parsed < 0) throw new IllegalArgumentException("Expected a finite nonnegative measurement.");
    return parsed;
  }
  private static int index(String value, int count) {
    int parsed = Integer.parseInt(value);
    if (parsed < 0 || parsed >= count) throw new IllegalArgumentException("Unknown measured box index.");
    return parsed;
  }
  private static ST_Agnode_s box(Globals globals, ST_Agraph_s graph, String name, double width, double height) {
    ST_Agnode_s node = agnode(globals, graph, new CString(name), true);
    set(globals, node, "label", "");
    set(globals, node, "shape", "box");
    set(globals, node, "fixedsize", "true");
    set(globals, node, "width", Double.toString(Math.max(1, width) / 72));
    set(globals, node, "height", Double.toString(Math.max(1, height) / 72));
    return node;
  }
  private static void edge(Globals globals, ST_Agraph_s graph, ST_Agnode_s tail, ST_Agnode_s head, int id) {
    ST_Agedge_s edge = agedge(globals, graph, tail, head, new CString("edge" + id), true);
    set(globals, edge, "arrowhead", "none");
  }
  public static void run() throws Exception {
    BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    if (!"inkstick-smetana 1".equals(input.readLine())) throw new IllegalArgumentException("Unknown measured-box protocol.");
    String header = input.readLine();
    if (header == null) throw new IllegalArgumentException("Missing graph header.");
    String[] fields = header.split(" ");
    if (fields.length != 4 || !"graph".equals(fields[0]) || !("TB".equals(fields[1]) || "LR".equals(fields[1]))) throw new IllegalArgumentException("Invalid graph header.");
    double nodesep = number(fields[2]), ranksep = number(fields[3]);
    Globals globals = Globals.open();
    try {
      ST_Agraph_s graph = agopen(globals, new CString("inkstick"), globals.Agdirected, null);
      set(globals, graph, "rankdir", fields[1]);
      set(globals, graph, "nodesep", Double.toString(nodesep / 72));
      set(globals, graph, "ranksep", Double.toString(ranksep / 72));
      ArrayList<ST_Agnode_s> nodes = new ArrayList<>();
      ArrayList<double[]> sizes = new ArrayList<>();
      boolean stopped = false, edgesStarted = false;
      String line; int edgeId = 0, captionId = 0;
      while ((line = input.readLine()) != null) {
        if (stopped) throw new IllegalArgumentException("Unexpected data after stop.");
        fields = line.split(" ");
        if (fields.length == 4 && "node".equals(fields[0]) && !edgesStarted && Integer.parseInt(fields[1]) == nodes.size()) {
          double width = number(fields[2]), height = number(fields[3]);
          nodes.add(box(globals, graph, "unit" + nodes.size(), width, height));
          sizes.add(new double[] {width, height});
        } else if ((fields.length == 3 || fields.length == 5) && "edge".equals(fields[0])) {
          edgesStarted = true;
          ST_Agnode_s tail = nodes.get(index(fields[1], nodes.size())), head = nodes.get(index(fields[2], nodes.size()));
          if (fields.length == 5 && tail != head) {
            // A numeric proxy reserves the caption measured by Inkstick's font.
            ST_Agnode_s caption = box(globals, graph, "caption" + captionId++, number(fields[3]), number(fields[4]));
            edge(globals, graph, tail, caption, edgeId++);
            edge(globals, graph, caption, head, edgeId++);
          } else edge(globals, graph, tail, head, edgeId++);
        } else if ("stop".equals(line)) stopped = true;
        else throw new IllegalArgumentException("Invalid measured-box record.");
      }
      if (!stopped || nodes.isEmpty()) throw new IllegalArgumentException("Incomplete measured-box graph.");
      ST_GVC_s context = gen.lib.gvc.gvc__c.gvContext(globals, new Object[0]);
      if (gen.lib.gvc.gvlayout__c.gvLayoutJobs(globals, context, graph) != 0) throw new IllegalStateException("Smetana layout failed.");
      ST_boxf bounds = GD_bb(graph);
      System.out.println("graph 1 " + ((bounds.UR.x - bounds.LL.x) / 72) + " " + ((bounds.UR.y - bounds.LL.y) / 72));
      for (int i = 0; i < nodes.size(); i++) {
        ST_pointf position = ND_coord(nodes.get(i)); double[] size = sizes.get(i);
        System.out.println("node unit" + i + " " + ((position.x - bounds.LL.x) / 72) + " " + ((position.y - bounds.LL.y) / 72) + " " + (size[0] / 72) + " " + (size[1] / 72));
      }
      System.out.println("stop");
    } finally { Globals.close(); }
  }
}
