export type InstructorFormData = {
  first_name: string;
  last_name: string;
  email: string;
  document: string;
  department: string;
  password: string;
  specialty: string;
  active: boolean;
};

export type InstructorFormErrors = Partial<
  Record<keyof InstructorFormData, string>
>;

export function emptyInstructorForm(): InstructorFormData {
  return {
    first_name: '',
    last_name: '',
    email: '',
    document: '',
    department: '',
    password: '',
    specialty: '',
    active: true,
  };
}

export function validateInstructorForm(
  form: InstructorFormData,
  editing = false
): InstructorFormErrors {
  const errors: InstructorFormErrors = {};

  if (!form.first_name.trim()) {
    errors.first_name = 'Ingrese los nombres.';
  }

  if (!form.last_name.trim()) {
    errors.last_name = 'Ingrese los apellidos.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Ingrese un correo electrónico válido.';
  }

  if (!editing && !form.password) {
    errors.password = 'Ingrese una contraseña.';
  }

  if (!form.specialty.trim()) {
    errors.specialty = 'Ingrese la especialidad.';
  }

  return errors;
}

export function buildInstructorPayload(
  form: InstructorFormData
) {
  return {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    email: form.email.trim(),
    document: form.document.trim() || null,
    department: form.department.trim(),
    specialty: form.specialty.trim(),
    active: form.active,
    ...(form.password
      ? { password: form.password }
      : {}),
  };
}