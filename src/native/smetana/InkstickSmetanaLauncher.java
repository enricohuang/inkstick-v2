package inkstick.smetana;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Path;
import java.lang.reflect.InvocationTargetException;

/** Original launcher. A runtime path is one literal argument, including when
 * its name contains platform classpath delimiters. No runtime is bundled. */
public final class InkstickSmetanaLauncher {
  public static void main(String[] args) {
    try {
      if (args.length != 1) throw new IllegalArgumentException("Expected one host-supplied Smetana runtime JAR.");
      URL own = InkstickSmetanaLauncher.class.getProtectionDomain().getCodeSource().getLocation();
      try (URLClassLoader loader = new URLClassLoader(new URL[] {own, Path.of(args[0]).toUri().toURL()}, ClassLoader.getPlatformClassLoader())) {
        loader.loadClass("inkstick.smetana.InkstickSmetanaBridge").getMethod("run").invoke(null);
      }
    } catch (Throwable error) {
      if (error instanceof InvocationTargetException) error = ((InvocationTargetException)error).getCause();
      System.err.println("Inkstick Smetana bridge failed: " + error.getClass().getSimpleName() + ": " + error.getMessage());
      System.exit(1);
    }
  }
}
