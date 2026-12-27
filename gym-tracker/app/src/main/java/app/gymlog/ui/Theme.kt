package app.gymlog.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.gymlog.data.MuscleGroup

private val lightColors = lightColorScheme(
    primary = Color(0xFF2447D8), onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE3FF), onPrimaryContainer = Color(0xFF061A66),
    secondary = Color(0xFFC2410C), onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFDCC8), onSecondaryContainer = Color(0xFF5A1C00),
    tertiary = Color(0xFF0F766E), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFBFF3E9), onTertiaryContainer = Color(0xFF00332E),
    background = Color(0xFFF7F8FF), onBackground = Color(0xFF161A2B),
    surface = Color(0xFFF7F8FF), onSurface = Color(0xFF161A2B),
    surfaceVariant = Color(0xFFE2E5F6), onSurfaceVariant = Color(0xFF4A5068),
    surfaceContainerLowest = Color.White, surfaceContainerLow = Color(0xFFF1F3FE),
    surfaceContainer = Color(0xFFEBEEFC), surfaceContainerHigh = Color(0xFFE5E9FB),
    surfaceContainerHighest = Color.White,
    outline = Color(0xFF767C96), outlineVariant = Color(0xFFC9CEE4),
)

private val darkColors = darkColorScheme(
    primary = Color(0xFFAFC0FF), onPrimary = Color(0xFF0A2391),
    primaryContainer = Color(0xFF2A41A8), onPrimaryContainer = Color(0xFFDFE5FF),
    secondary = Color(0xFFFFB58F), onSecondary = Color(0xFF5A1C00),
    secondaryContainer = Color(0xFF7E300B), onSecondaryContainer = Color(0xFFFFDCC8),
    tertiary = Color(0xFF6FDCCB), onTertiary = Color(0xFF003731),
    tertiaryContainer = Color(0xFF0B5049), onTertiaryContainer = Color(0xFFBFF3E9),
    background = Color(0xFF0F1220), onBackground = Color(0xFFE4E7F6),
    surface = Color(0xFF0F1220), onSurface = Color(0xFFE4E7F6),
    surfaceVariant = Color(0xFF363C55), onSurfaceVariant = Color(0xFFBCC2DB),
    surfaceContainerLowest = Color(0xFF0A0D18), surfaceContainerLow = Color(0xFF151929),
    surfaceContainer = Color(0xFF1A1F32), surfaceContainerHigh = Color(0xFF22283D),
    surfaceContainerHighest = Color(0xFF22283D),
    outline = Color(0xFF8890AB), outlineVariant = Color(0xFF3D445E),
)

/** Uses its own palette rather than the wallpaper's, because color identifies muscle groups here. */
@Composable
fun GymTheme(content: @Composable () -> Unit) =
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) darkColors else lightColors, content = content)

val MuscleGroup.color: Color
    @Composable get() = Color(if (isSystemInDarkTheme()) dark else light)
